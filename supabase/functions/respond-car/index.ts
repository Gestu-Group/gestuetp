import { createClient } from 'npm:@supabase/supabase-js@2'
import { logActivity } from '../_shared/audit-log.ts'
import { authenticateCaller } from '../_shared/auth.ts'
import { ACTION_ROLES, MAX_TEXT, personName } from '../_shared/client-actions.ts'
import { hasMissionRole } from '../_shared/client-approvers.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'
import { notifyMany } from '../_shared/notify.ts'

const NOT_FOUND = "Cette action n'est pas ouverte à votre réponse."
const text = (value: unknown): string => typeof value === 'string' ? value.trim() : ''

/** Date AAAA-MM-JJ qui existe au calendrier. */
function isDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

/**
 * Réponse du client à une action corrective :
 * { car_id, action, target_date, delay_reason?, responsible_id?, root_cause? }.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)
    const caller = auth.profile

    const body = await req.json() as Record<string, unknown>
    const [carId, action, targetDate, delay, responsible, cause] =
      ['car_id', 'action', 'target_date', 'delay_reason', 'responsible_id', 'root_cause'].map((k) => text(body[k]))
    if (!carId) return refuse('car_id requis', 400)

    // Même réponse pour une action inconnue et pour celle d'un autre client.
    const { data: car, error: carError } = await admin
      .from('corrective_action_requests').select('id, code, mission_id, deadline').eq('id', carId).maybeSingle()
    if (carError) { console.error('respond-car action:', carError.message); return refuse(CHECK_FAILED, 500) }
    if (!car?.mission_id) return refuse(NOT_FOUND, 403)
    const { data: mission, error: missionError } = await admin
      .from('missions').select('id, cabinet_id, client_id, lead_auditor_id, associate_id').eq('id', car.mission_id).maybeSingle()
    if (missionError) { console.error('respond-car mission:', missionError.message); return refuse(CHECK_FAILED, 500) }
    if (!mission?.client_id || !(await hasMissionRole(admin, caller.id, mission, ACTION_ROLES))) return refuse(NOT_FOUND, 403)

    if (!action) return refuse("Décrivez l'action prévue.", 400)
    if ([action, delay, cause].some((t) => t.length > MAX_TEXT)) return refuse(`Un texte dépasse ${MAX_TEXT} caractères.`, 400)
    if (!isDate(targetDate)) return refuse('Choisissez une date.', 400)
    if (targetDate < new Date().toISOString().slice(0, 10)) return refuse('Choisissez une date à venir.', 400)
    const isLate = car.deadline !== null && targetDate > car.deadline
    if (isLate && !delay) return refuse("Cette date dépasse l'échéance demandée : expliquez pourquoi.", 400)

    if (responsible) {
      const { data: contact, error: contactError } = await admin
        .from('client_portal_contacts').select('id').eq('id', responsible).eq('client_org_id', mission.client_id).maybeSingle()
      if (contactError) { console.error('respond-car contact:', contactError.message); return refuse(CHECK_FAILED, 500) }
      if (!contact) return refuse('Choisissez une personne de votre organisation.', 400)
    }

    const { data: profile } = await admin.from('users').select('first_name, last_name').eq('id', caller.id).maybeSingle()
    const { data: saved, error } = await admin.rpc('respond_to_action', {
      p_action: car.id, p_user: caller.id, p_name: personName(profile),
      p_text: action, p_cause: cause || null, p_date: targetDate,
      p_responsible: responsible || null, p_delay: isLate ? delay : null,
    })
    if (error) { console.error('respond-car:', error.message); return refuse("Votre réponse n'a pas pu être enregistrée.", 500) }
    if (saved !== true) return refuse("Cette action n'attend plus de réponse. Rechargez la page.", 409)

    await logActivity(admin, {
      organizationId: mission.cabinet_id, actorUserId: caller.id,
      action: 'action_plan.responded', targetType: 'action_plan', targetId: car.id, targetLabel: car.code,
      summary: `Réponse du client, action ${car.code}`,
    })
    await notifyMany(admin, [mission.lead_auditor_id, mission.associate_id], {
      type: 'car',
      title: `Réponse du client : ${car.code}`,
      body: isLate ? "Le client propose une date après l'échéance. Acceptez sa réponse ou demandez une précision." : 'Acceptez sa réponse ou demandez une précision.',
      link: `/missions/${mission.id}`,
      metadata: { mission_id: mission.id, action_id: car.id },
    })
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (err) {
    console.error('respond-car unexpected:', err instanceof Error ? err.message : err)
    return refuse('Erreur interne', 500)
  }
})
