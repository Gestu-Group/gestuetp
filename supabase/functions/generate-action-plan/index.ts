import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { logActivity } from '../_shared/audit-log.ts'
import { authenticateCaller } from '../_shared/auth.ts'
import { ACTION_ROLES, DEFAULT_RESPONSE_DAYS, informClientOfActions, personName } from '../_shared/client-actions.ts'
import { findMissionContacts } from '../_shared/client-approvers.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'

const MAX_RESPONSE_DAYS = 90
const DAY = 86_400_000
const FAILED = "Le plan n'a pas pu être envoyé. Réessayez dans un instant."

/** Refus de send_action_plan (00426). */
const REFUSALS: Record<string, [string, number]> = {
  forbidden: ["Seuls le chef de mission et l'associé envoient le plan d'action.", 403],
  step: ["Le plan s'envoie une fois la mission clôturée.", 409],
  sent: ['Le plan a déjà été envoyé. Rechargez la page.', 409],
  changed: ['Le plan a changé depuis votre relecture. Fermez cette fenêtre, puis relisez-le avant de l\'envoyer.', 409],
  past: ['Une échéance est déjà passée. Changez-la avant d\'envoyer le plan.', 409],
  empty: ['Le plan ne contient aucune action à envoyer.', 409],
}

interface Mission { id: string; name: string; cabinet_id: string; client_id: string | null; lead_auditor_id: string | null; associate_id: string | null }

const done = (body: Record<string, unknown>): Response =>
  new Response(JSON.stringify(body), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

/**
 * Plan d'action d'une mission, préparé par l'équipe dans l'application :
 * { mission_id, action: 'send', response_days?, seen_at } l'envoie au client ou le lui remet,
 * { mission_id, action: 'open_follow_up', response_days? } ouvre le suivi d'un plan remis,
 * { mission_id, action: 'remind', car_id } rappelle une action, une fois par jour.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)
    const caller = auth.profile

    const { mission_id, action, response_days = DEFAULT_RESPONSE_DAYS, seen_at, car_id } = await req.json() as Record<string, unknown>
    if (typeof mission_id !== 'string' || !mission_id) return refuse('mission_id requis', 400)

    const { data: mission, error: missionError } = await admin
      .from('missions').select('id, name, cabinet_id, client_id, lead_auditor_id, associate_id').eq('id', mission_id).maybeSingle<Mission>()
    if (missionError) { console.error('generate-action-plan mission:', missionError.message); return refuse(CHECK_FAILED, 500) }
    if (!mission) return refuse('Mission introuvable', 404)
    if (caller.role === 'client' || (mission.lead_auditor_id !== caller.id && mission.associate_id !== caller.id)) return refuse(...REFUSALS.forbidden)
    if (typeof response_days !== 'number' || !Number.isInteger(response_days) || response_days < 1 || response_days > MAX_RESPONSE_DAYS) {
      return refuse(`Le délai de réponse va de 1 à ${MAX_RESPONSE_DAYS} jours.`, 400)
    }

    if (action === 'send') return await sendPlan(admin, mission, caller.id, response_days, seen_at)
    if (action === 'open_follow_up') return await openFollowUp(admin, mission, caller.id, response_days)
    if (action === 'remind') return await remind(admin, mission, car_id)
    return refuse('Une nouvelle version est disponible. Rechargez la page.', 400)
  } catch (err) {
    console.error('generate-action-plan unexpected:', err instanceof Error ? err.message : err)
    return refuse('Erreur interne', 500)
  }
})

async function sendPlan(admin: SupabaseClient, mission: Mission, callerId: string, days: number, seenAt: unknown): Promise<Response> {
  if (typeof seenAt !== 'string' || !seenAt) return refuse(...REFUSALS.changed)
  const { data: profile, error: profileError } = await admin.from('users').select('first_name, last_name').eq('id', callerId).maybeSingle()
  if (profileError) console.error('generate-action-plan expéditeur:', profileError.message)
  const { data, error } = await admin.rpc('send_action_plan', {
    p_mission: mission.id, p_user: callerId, p_name: personName(profile), p_response_days: days, p_seen: seenAt,
  })
  if (error) { console.error('generate-action-plan send:', error.message); return refuse(FAILED, 500) }
  const result = data as { status: string; count: number; major: number; follow_up: boolean }
  if (result.status !== 'ok') return refuse(...(REFUSALS[result.status] ?? [FAILED, 500] as [string, number]))

  await logActivity(admin, {
    organizationId: mission.cabinet_id, actorUserId: callerId,
    action: result.follow_up ? 'action_plan.sent' : 'action_plan.delivered', targetType: 'action_plan', targetId: mission.id, targetLabel: mission.name,
    summary: `Plan d'action ${result.follow_up ? 'envoyé au client' : 'remis au client, sans suivi'} : ${result.count} action(s)`,
  })
  return done({ success: true, count: result.count, informed: await inform(admin, mission, { kind: result.follow_up ? 'created' : 'delivered', count: result.count }) })
}

async function openFollowUp(admin: SupabaseClient, mission: Mission, callerId: string, days: number): Promise<Response> {
  const { data: count, error } = await admin.rpc('open_action_plan_follow_up', { p_mission: mission.id, p_user: callerId, p_response_days: days })
  if (error) { console.error('generate-action-plan suivi:', error.message); return refuse("Le suivi n'a pas pu être ouvert. Réessayez dans un instant.", 500) }
  if (!count) return refuse('Ce plan est déjà suivi. Rechargez la page.', 409)
  await logActivity(admin, {
    organizationId: mission.cabinet_id, actorUserId: callerId,
    action: 'action_plan.follow_up_opened', targetType: 'action_plan', targetId: mission.id, targetLabel: mission.name,
    summary: `Suivi du plan d'action ouvert : ${count} action(s)`,
  })
  return done({ success: true, count, informed: await inform(admin, mission, { kind: 'follow_up_opened', count }) })
}

async function remind(admin: SupabaseClient, mission: Mission, carId: unknown): Promise<Response> {
  if (typeof carId !== 'string' || !carId) return refuse('car_id requis', 400)
  const { data: car, error } = await admin.from('corrective_action_requests')
    .select('id, status, deadline, client_target_date, response_due_date').eq('id', carId).eq('mission_id', mission.id).maybeSingle()
  if (error) { console.error('generate-action-plan rappel:', error.message); return refuse(CHECK_FAILED, 500) }
  if (!car || (car.status !== 'open' && car.status !== 'in_progress')) return refuse("Cette action n'attend plus le client. Rechargez la page.", 409)

  // Vérifié d'abord : sans personne à prévenir, la relance du jour n'est pas consommée.
  const people = mission.client_id ? await findMissionContacts(admin, { ...mission, client_id: mission.client_id }, ACTION_ROLES) : []
  if (people.length === 0) return refuse("Personne n'a été prévenu : aucun interlocuteur ne peut répondre pour cette mission. Vérifiez les accès au portail dans le cadrage.", 409)

  // Noté avant l'envoi : deux clics rapprochés ne font qu'un message.
  const { data: taken, error: noted } = await admin.from('corrective_action_requests').update({ last_reminder_at: new Date().toISOString() })
    .eq('id', car.id).in('status', ['open', 'in_progress'])
    .or(`last_reminder_at.is.null,last_reminder_at.lt.${new Date(Date.now() - DAY).toISOString()}`).select('id')
  if (noted) { console.error('generate-action-plan rappel:', noted.message); return refuse(CHECK_FAILED, 500) }
  if (!taken || taken.length === 0) return refuse("Le client a déjà été relancé aujourd'hui pour cette action.", 409)
  const answer = car.status === 'open'
  const informed = await inform(admin, mission, { kind: 'reminder', actionId: car.id, answer, dueDate: answer ? car.response_due_date : car.client_target_date ?? car.deadline })
  return done({ success: true, informed })
}

/** Nombre de personnes prévenues. Une mission sur sa propre organisation n'a pas de client à prévenir. */
function inform(admin: SupabaseClient, mission: Mission, message: Parameters<typeof informClientOfActions>[2]): Promise<number> {
  return mission.client_id ? informClientOfActions(admin, { ...mission, client_id: mission.client_id }, message) : Promise.resolve(0)
}
