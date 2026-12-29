import { createClient } from 'npm:@supabase/supabase-js@2'
import { authenticateCaller } from '../_shared/auth.ts'
import { logActivity } from '../_shared/audit-log.ts'
import { ACTION_ROLES, personName } from '../_shared/client-actions.ts'
import { hasMissionRole } from '../_shared/client-approvers.ts'
import { frenchDate } from '../_shared/client-exchanges.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, MISSION_CLOSED, refuse } from '../_shared/mission-steps.ts'
import { isInMissionTeam } from '../_shared/mission-team.ts'
import { notifyMany } from '../_shared/notify.ts'

const NOT_FOUND = "Cet entretien n'est pas disponible."
const NOT_AHEAD = "Cet entretien n'est plus à venir. Rechargez la page."
const MAX_MESSAGE = 1000

/**
 * Le client demande un autre horaire : { interview_id, message }.
 * L'entretien n'est pas modifié. L'équipe est prévenue et décide.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)
    const caller = auth.profile

    const { interview_id, message } = await req.json() as Record<string, unknown>
    if (typeof interview_id !== 'string' || !interview_id) return refuse('interview_id requis', 400)
    const text = typeof message === 'string' ? message.trim() : ''
    if (!text) return refuse('Indiquez les horaires qui vous conviennent.', 400)
    if (text.length > MAX_MESSAGE) return refuse(`${MAX_MESSAGE} caractères au maximum.`, 400)

    const { data: interview, error } = await admin.from('interview_schedules')
      .select('id, mission_id, auditor_id, title, scheduled_date, status').eq('id', interview_id).maybeSingle()
    if (error) { console.error('request-interview-change:', error.message); return refuse(CHECK_FAILED, 500) }
    if (!interview) return refuse(NOT_FOUND, 403)
    // Même réponse pour un entretien inconnu et pour celui d'un autre client.
    const { data: mission, error: missionError } = await admin
      .from('missions').select('id, status, cabinet_id, client_id, lead_auditor_id, associate_id').eq('id', interview.mission_id).maybeSingle()
    if (missionError) { console.error('request-interview-change mission:', missionError.message); return refuse(CHECK_FAILED, 500) }
    if (!mission?.client_id || !(await hasMissionRole(admin, caller.id, mission, ACTION_ROLES))) return refuse(NOT_FOUND, 403)
    if (mission.status === 'closure') return refuse(MISSION_CLOSED, 409)
    if (interview.status !== 'scheduled' || interview.scheduled_date < new Date().toISOString().slice(0, 10)) {
      return refuse(NOT_AHEAD, 409)
    }

    const { data: person, error: personError } = await admin.from('users').select('first_name, last_name').eq('id', caller.id).maybeSingle()
    if (personError) console.error('request-interview-change personne:', personError.message)
    const name = personName(person)
    const { error: insertError } = await admin.from('interview_reschedule_requests')
      .insert({ interview_id: interview.id, mission_id: mission.id, message: text, requested_by: caller.id, requested_by_name: name })
    if (insertError?.code === '23505') return refuse("Une demande est déjà en cours pour cet entretien. L'équipe d'audit va vous répondre.", 409)
    // L'équipe vient de déplacer ou d'annuler l'entretien (contrôle fait en base).
    if (insertError?.code === '23514') return refuse(NOT_AHEAD, 409)
    if (insertError) { console.error('request-interview-change:', insertError.message); return refuse("Votre demande n'a pas pu être envoyée.", 500) }

    await logActivity(admin, {
      organizationId: mission.cabinet_id, actorUserId: caller.id,
      action: 'interview.change_requested', targetType: 'mission', targetId: mission.id, targetLabel: interview.title,
      summary: "Le client demande un autre horaire d'entretien",
    })
    const notice = {
      type: 'client_response', title: `Autre horaire demandé : ${interview.title}`,
      body: `${name ?? 'Le client'}, pour l'entretien du ${frenchDate(interview.scheduled_date)} : ${text}`,
      metadata: { mission_id: mission.id },
    }
    // La planification n'est ouverte qu'au chef de mission et à l'associé.
    const leads = [mission.lead_auditor_id, mission.associate_id]
    await notifyMany(admin, leads, { ...notice, link: `/missions/${mission.id}?tab=planning&sub=entretiens` })
    const auditor: string | null = interview.auditor_id
    // Il a pu quitter la mission depuis : le message du client ne sort pas de l'équipe.
    if (auditor && !leads.includes(auditor) && await isInMissionTeam(admin, auditor, mission)) {
      await notifyMany(admin, [auditor], { ...notice, link: `/missions/${mission.id}?tab=overview` })
    }
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (err) {
    console.error('request-interview-change unexpected:', err instanceof Error ? err.message : err)
    return refuse('Erreur interne', 500)
  }
})
