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

/** Une évaluation attend-elle une décision à l'étape de l'utilisateur ? */
export function isActionable(a: Pick<ReviewAssessment, 'status'>, stage: ReviewStage, mission: { status: string }): boolean {
  if (mission.status === 'closure') return false
  return a.status === (stage === 'lead_review' ? 'submitted' : 'in_review')
}
