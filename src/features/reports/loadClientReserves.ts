import { supabase } from '../../lib/supabase'
import type { AssessmentWithControl, ClientReserve } from './audit-report/context'

interface ReserveRow {
  assessment_id: string
  comment: string | null
  created_at: string
  validated_by: string
}

interface ContestRow { assessment_id: string; reason: string; response: string | null }

/**
 * Réserves exprimées par l'entité auditée, avec la contestation et la réponse qui les précèdent.
 * CRITIQUE : une lecture en échec interrompt le rapport, qui serait sinon remis sans elles.
 */
export async function loadClientReserves(
  mission: { id: string; client_id: string }, assessments: AssessmentWithControl[],
): Promise<ClientReserve[]> {
  const { data: rows, error } = await supabase
    .from('assessment_validations')
    .select('assessment_id, comment, created_at, validated_by, control:control_assessments!inner(mission_id)')
    .eq('control.mission_id', mission.id)
    .eq('stage', 'client_review')
    .eq('with_reserve', true)
    .order('created_at', { ascending: false })
    .returns<ReserveRow[]>()
  if (error) {
    console.error('[loadClientReserves] reserves:', error.message)
    throw new Error('Chargement des réserves impossible')
  }
  if (rows.length === 0) return []

  const [contests, contacts] = await Promise.all([
    supabase.from('result_contests').select('assessment_id, reason, response')
      .eq('mission_id', mission.id).order('contested_at', { ascending: false }).returns<ContestRow[]>(),
    supabase.from('client_portal_contacts').select('user_id, contact_name')
      .eq('client_org_id', mission.client_id).returns<{ user_id: string | null; contact_name: string }[]>(),
  ])
  if (contests.error) {
    console.error('[loadClientReserves] contests:', contests.error.message)
    throw new Error('Chargement des réserves impossible')
  }
  // Sans le nom, la réserve reste lisible et datée : le rapport n'est pas bloqué.
  if (contacts.error) console.error('[loadClientReserves] contacts:', contacts.error.message)
  const names = new Map((contacts.data ?? []).map((c) => [c.user_id, c.contact_name]))

  return assessments
    .filter((a) => a.status === 'approved')
    .flatMap((a): ClientReserve[] => {
      const reserve = rows.find((r) => r.assessment_id === a.id)
      if (!reserve) return []
      const contest = contests.data.find((c) => c.assessment_id === a.id)
      return [{
        assessmentId: a.id,
        text: reserve.comment ?? '',
        expressedAt: reserve.created_at,
        expressedBy: names.get(reserve.validated_by) ?? null,
        position: contest?.reason ?? null,
        response: contest?.response ?? null,
      }]
    })
    .sort((a, b) => a.expressedAt.localeCompare(b.expressedAt))
}
