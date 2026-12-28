import { createClient } from 'npm:@supabase/supabase-js@2'
import { authenticateCaller } from '../_shared/auth.ts'
import { frenchDate, informClientOfExchange } from '../_shared/client-exchanges.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, MISSION_CLOSED, refuse } from '../_shared/mission-steps.ts'
import { requireMissionTeam } from '../_shared/mission-team.ts'

const KINDS = {
  scheduled: 'interview_scheduled', updated: 'interview_updated', postponed: 'interview_postponed',
  cancelled: 'interview_cancelled', deleted: 'interview_cancelled',
} as const

/** Un avis doit correspondre à ce qui est enregistré : pas d'annulation annoncée pour un entretien maintenu. */
const EXPECTED: Record<string, string> = { scheduled: 'scheduled', updated: 'scheduled', postponed: 'rescheduled', cancelled: 'cancelled' }

const isEvent = (v: unknown): v is keyof typeof KINDS => typeof v === 'string' && Object.hasOwn(KINDS, v)

/**
 * Prévient le client d'un entretien prévu, modifié, reporté ou annulé : { interview_id, event }.
 * L'écran enregistre lui-même l'entretien. Seule la suppression se fait ici, pour que l'avis parte avec elle.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)

    const { interview_id, event } = await req.json() as Record<string, unknown>
    if (typeof interview_id !== 'string' || !interview_id || !isEvent(event)) return refuse('interview_id et event requis', 400)

    const { data: interview, error } = await admin.from('interview_schedules')
      .select('id, mission_id, title, scheduled_date, scheduled_time, location, status').eq('id', interview_id).maybeSingle()
    if (error) { console.error('notify-interview:', error.message); return refuse(CHECK_FAILED, 500) }
    if (!interview) return refuse('Entretien introuvable', 404)
    const team = await requireMissionTeam(admin, auth.profile, interview.mission_id)
    if (!team.ok) return refuse(team.message, team.status)
    const { data: mission, error: missionError } = await admin
      .from('missions').select('id, name, status, cabinet_id, client_id').eq('id', interview.mission_id).single()
    if (missionError) { console.error('notify-interview mission:', missionError.message); return refuse(CHECK_FAILED, 500) }
    if (mission.status === 'closure') return refuse(MISSION_CLOSED, 409)

    if (event === 'deleted') {
      const { error: deleteError } = await admin.from('interview_schedules').delete().eq('id', interview.id)
      if (deleteError) { console.error('notify-interview suppression:', deleteError.message); return refuse("L'entretien n'a pas pu être supprimé.", 500) }
    }

    // Rien à annoncer pour un entretien passé, terminé, ou déjà annulé quand on le supprime.
    const past = interview.scheduled_date < new Date().toISOString().slice(0, 10)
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
