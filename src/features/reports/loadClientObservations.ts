import { supabase } from '../../lib/supabase'
import type { ResultContest } from '../../types/database.types'
import { readContactNames } from '../missions/client-review/useMissionFollowUp'
import type { AssessmentWithControl, ClientReserve, ObservationSummary } from './audit-report/context'

type Row = Pick<ResultContest, 'assessment_id' | 'kind' | 'reason' | 'contested_by' | 'contested_at' | 'decision' | 'response'>

/**
 * Observations de l'entité auditée : ses réserves, reproduites avec la réponse de l'équipe, et leur nombre.
 * CRITIQUE : une lecture en échec interrompt le rapport, qui serait sinon remis sans elles.
 */
export async function loadClientObservations(
  mission: { id: string; client_id: string }, assessments: AssessmentWithControl[],
): Promise<{ reserves: ClientReserve[]; summary: ObservationSummary }> {
  const { data: rows, error } = await supabase.from('result_contests')
    .select('assessment_id, kind, reason, contested_by, contested_at, decision, response')
    .eq('mission_id', mission.id).order('contested_at').returns<Row[]>()
  if (error) {
    console.error('[loadClientObservations]', error.message)
    throw new Error('Chargement des observations impossible')
  }
  const summary = { total: rows.length, unexamined: rows.filter((r) => r.decision === null).length }
  const known = new Set(assessments.map((a) => a.id))
  const reserves = rows.filter((r) => r.kind === 'reserve' && known.has(r.assessment_id))
  if (reserves.length === 0) return { reserves: [], summary }
  // Sans le nom, la réserve reste lisible et datée : le rapport n'est pas bloqué.
  const names = await readContactNames(mission.client_id)
  return {
    summary,
    reserves: reserves.map((r) => ({
      assessmentId: r.assessment_id, text: r.reason, expressedAt: r.contested_at, expressedBy: names.get(r.contested_by) ?? null,
      decision: r.decision, response: r.response,
    })),
  }
}
