import { createClient } from 'npm:@supabase/supabase-js@2'
import { logActivity } from '../_shared/audit-log.ts'
import { authenticateCaller } from '../_shared/auth.ts'
import { personName } from '../_shared/client-actions.ts'
import { ALL_ROLES, type ClientContact, findMissionContacts, informClientOfResults } from '../_shared/client-approvers.ts'
import { dueIn } from '../_shared/client-exchanges.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, hasClientStep, refuse } from '../_shared/mission-steps.ts'

const NO_CONTACT = 'Aucun contact du client n’a accès à cette mission. Dans l’étape Cadrage, invitez une personne au portail, puis réessayez.'
const DEFAULT_DAYS = 15
const MAX_DAYS = 90
const MAX_NOTE = 500

/** Transmet les résultats au client : { mission_id, response_days?, comment? }. Les contrôles restent approuvés. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)
    const caller = auth.profile

    const { mission_id, response_days, comment } = await req.json() as Record<string, unknown>
    if (typeof mission_id !== 'string' || !mission_id) return refuse('mission_id requis', 400)
    const days = response_days === undefined || response_days === null ? DEFAULT_DAYS : response_days
    if (typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > MAX_DAYS) return refuse(`Le délai doit être compris entre 1 et ${MAX_DAYS} jours.`, 400)
    const note = typeof comment === 'string' ? comment.trim() : ''
    if (note.length > MAX_NOTE) return refuse(`Votre message dépasse ${MAX_NOTE} caractères.`, 400)

    const { data: mission, error: missionError } = await admin.from('missions')
      .select('id, name, cabinet_id, client_id, lead_auditor_id, associate_id, status, is_demo, workflow_version, kind, workflow_disabled_steps')
      .eq('id', mission_id).maybeSingle()
    if (missionError) { console.error('send-to-client mission:', missionError.message); return refuse(CHECK_FAILED, 500) }
    if (!mission) return refuse('Mission introuvable', 404)
    if (caller.role === 'client') return refuse('Accès interdit', 403)
    if (mission.lead_auditor_id !== caller.id && mission.associate_id !== caller.id) return refuse('Accès interdit', 403)
    if (!hasClientStep(mission)) return refuse('Le parcours de cette mission ne prévoit pas de transmission au client : clôturez-la directement.', 409)
    if (mission.status !== 'internal_review') return refuse('La mission doit être en revue interne pour transmettre les résultats au client.', 409)

    const { data: controls, error: controlsError } = await admin.from('control_assessments').select('id, status').eq('mission_id', mission_id)
    if (controlsError) { console.error('send-to-client controls:', controlsError.message); return refuse(CHECK_FAILED, 500) }
    if (controls.length === 0 || controls.some((c) => c.status !== 'approved')) {
      return refuse('Tous les contrôles doivent être approuvés avant la transmission au client.', 409)
    }

    let contacts: ClientContact[]
    try {
      contacts = await findMissionContacts(admin, mission, ALL_ROLES)
    } catch (err) {
      console.error('send-to-client contacts:', err instanceof Error ? err.message : err)
      return refuse(CHECK_FAILED, 500)
    }
    // Une mission de démonstration n'a pas de vrai client.
    if (contacts.length === 0 && !mission.is_demo) return refuse(NO_CONTACT, 409)

    const dueDate = dueIn(days)
    // Étape, contrôles et accord de l'associé revérifiés sous verrou : un renvoi ne peut pas passer entre-temps (00425).
    const { data: outcome, error: moveError } = await admin.rpc('send_mission_results', { p_mission: mission_id, p_due: dueDate })
    if (moveError) { console.error('send-to-client update:', moveError.message); return refuse('Erreur lors de la transmission au client', 500) }
    if (outcome === 'agreement') return refuse('L’associé doit d’abord donner son accord sur les résultats.', 409)
    if (outcome !== 'ok') return refuse('La mission vient de changer. Rechargez la page.', 409)

    const { data: profile } = await admin.from('users').select('first_name, last_name').eq('id', caller.id).maybeSingle()
    const { error: eventError } = await admin.from('mission_status_events').insert({
      mission_id, organization_id: mission.cabinet_id, event_type: 'sent_to_client',
      actor_user_id: caller.id, actor_label: personName(profile), reason: note || null,
      from_status: 'internal_review', to_status: 'client_review', metadata: { count: controls.length, due_date: dueDate },
    })
    if (eventError) console.error('send-to-client event:', eventError.message)
    await logActivity(admin, {
      organizationId: mission.cabinet_id, actorUserId: caller.id, action: 'mission.results_sent',
      targetType: 'mission', targetId: mission_id, targetLabel: mission.name,
      summary: 'Résultats transmis au client', metadata: { count: controls.length, due_date: dueDate },
    })
    await informClientOfResults(admin, mission, contacts, { kind: 'sent', count: controls.length, dueDate, note: note || null })

    return new Response(JSON.stringify({ success: true, count: controls.length, due_date: dueDate }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('send-to-client-review unexpected:', err instanceof Error ? err.message : err)
    return refuse('Erreur interne', 500)
  }
})
