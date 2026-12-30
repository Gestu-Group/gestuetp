import type { ReviewAssessment } from '../useReviewAssessments'

export type ReviewStage = 'lead_review' | 'associate_review'

/** Étape de revue de l'utilisateur sur cette mission, ou null s'il ne peut pas valider. */
export function resolveReviewStage(
  profileId: string | undefined,
  leadId: string | null | undefined,
  associateId: string | null | undefined,
): ReviewStage | null {
  if (profileId && profileId === associateId) return 'associate_review'
  if (profileId && profileId === leadId) return 'lead_review'
  return null
}

/** Pendant la validation client, « in_review » veut dire « attend le client ». */
export function isWithClient(status: string, missionStatus: string): boolean {
  return missionStatus === 'client_review' && status === 'in_review'
}

interface ReviewMission {
  status: string
  lead_auditor_user: { id: string } | null
}

/** Une évaluation attend-elle une décision à l'étape de l'utilisateur ? */
export function isActionable(a: Pick<ReviewAssessment, 'status' | 'auditor_id'>, stage: ReviewStage, mission: ReviewMission): boolean {
  if (mission.status === 'closure') return false
  if (stage === 'lead_review') return a.status === 'submitted'
  // Contrôle rejeté par le client et corrigé par le chef de mission : l'associé le relit avant son renvoi.
  if (mission.status === 'client_review') return a.status === 'submitted' && a.auditor_id === mission.lead_auditor_user?.id
  return a.status === 'in_review'
}
