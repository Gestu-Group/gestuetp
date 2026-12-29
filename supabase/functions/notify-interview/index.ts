import { createClient } from 'npm:@supabase/supabase-js@2'
import { authenticateCaller } from '../_shared/auth.ts'
import { frenchDate, informClientOfExchange } from '../_shared/client-exchanges.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, MISSION_CLOSED, refuse } from '../_shared/mission-steps.ts'
import { requireMissionTeam } from '../_shared/mission-team.ts'

const KINDS = {
  scheduled: 'interview_scheduled', updated: 'interview_updated', postponed: 'interview_postponed',
  cancelled: 'interview_cancelled', deleted: 'interview_cancelled', kept: 'interview_kept',
} as const

/** Un avis doit correspondre à ce qui est enregistré : pas d'annulation annoncée pour un entretien maintenu. */
const EXPECTED: Record<string, string> = { scheduled: 'scheduled', updated: 'scheduled', postponed: 'rescheduled', cancelled: 'cancelled', kept: 'scheduled' }

const MAX_AT_ONCE = 200
const readIds = (v: unknown): string[] | null =>
  Array.isArray(v) && v.length > 0 && v.length <= MAX_AT_ONCE && v.every((id) => typeof id === 'string' && id) ? v as string[] : null

const isEvent = (v: unknown): v is keyof typeof KINDS => typeof v === 'string' && Object.hasOwn(KINDS, v)

/**
 * Prévient le client d'un entretien prévu, modifié, reporté ou annulé : { interview_id, event }.
 * Plusieurs entretiens prévus d'un coup : { interview_ids, event: 'scheduled' }, un seul message.
 * « kept » répond à une demande d'autre horaire : l'entretien reste où il est.
 * L'écran enregistre lui-même l'entretien. Seule la suppression se fait ici, pour que l'avis parte avec elle.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)

    const { interview_id, interview_ids, event } = await req.json() as Record<string, unknown>
    const ids = interview_ids === undefined ? readIds([interview_id]) : readIds(interview_ids)
    if (!ids || !isEvent(event) || (ids.length > 1 && event !== 'scheduled')) return refuse('interview_id et event requis', 400)

    const { data: interviews, error } = await admin.from('interview_schedules')
      .select('id, mission_id, title, scheduled_date, scheduled_time, location, status').in('id', ids).order('scheduled_date')
    if (error) { console.error('notify-interview:', error.message); return refuse(CHECK_FAILED, 500) }
    const interview = interviews?.[0]
    if (!interview || interviews.some((i) => i.mission_id !== interview.mission_id)) return refuse('Entretien introuvable', 404)
    const team = await requireMissionTeam(admin, auth.profile, interview.mission_id)
    if (!team.ok) return refuse(team.message, team.status)
    const { data: mission, error: missionError } = await admin
      .from('missions').select('id, name, status, cabinet_id, client_id').eq('id', interview.mission_id).single()
    if (missionError) { console.error('notify-interview mission:', missionError.message); return refuse(CHECK_FAILED, 500) }
    if (mission.status === 'closure') return refuse(MISSION_CLOSED, 409)

    const today = new Date().toISOString().slice(0, 10)
    if (ids.length > 1) {
      const planned = interviews.filter((i) => i.status === 'scheduled' && i.scheduled_date >= today)
      if (planned.length > 0) await informClientOfExchange(admin, mission, { kind: 'interviews_planned', count: planned.length, from: planned[0].scheduled_date })
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    if (event === 'deleted') {
      const { error: deleteError } = await admin.from('interview_schedules').delete().eq('id', interview.id)
      if (deleteError) { console.error('notify-interview suppression:', deleteError.message); return refuse("L'entretien n'a pas pu être supprimé.", 500) }
    }

    if (event === 'kept') {
      const { data: closed, error: closeError } = await admin.from('interview_reschedule_requests')
        .update({ handled_at: new Date().toISOString() }).eq('interview_id', interview.id).is('handled_at', null).select('id')
      if (closeError) { console.error('notify-interview demande:', closeError.message); return refuse("Votre réponse n'a pas pu être enregistrée.", 500) }
      if ((closed ?? []).length === 0) return refuse('Cette demande a déjà été traitée. Rechargez la page.', 409)
    }

    // Rien à annoncer pour un entretien passé, terminé, ou déjà annulé quand on le supprime.
    const past = interview.scheduled_date < today
    const matches = event === 'deleted' ? interview.status === 'scheduled' || interview.status === 'rescheduled' : interview.status === EXPECTED[event]
    const silent = past || !matches
    if (!silent) {
      const time = interview.scheduled_time ? ` à ${interview.scheduled_time.slice(0, 5)}` : ''
      const place = interview.location && (event === 'scheduled' || event === 'updated') ? `, ${interview.location}` : ''
      await informClientOfExchange(admin, mission, {
        kind: KINDS[event], title: interview.title, when: `le ${frenchDate(interview.scheduled_date)}${time}${place}`,
      })
    }
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (err) {
    console.error('notify-interview unexpected:', err instanceof Error ? err.message : err)
    return refuse('Erreur interne', 500)
  }
})
