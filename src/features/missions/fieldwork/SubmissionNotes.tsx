import { EVIDENCE_GAP_REASONS, NA_REASONS } from '../../../lib/constants'
import type { ControlAssessment } from '../../../types/database.types'
import { useAssessmentGap } from './useAssessmentGap'

const BLOCK = 'rounded-lg bg-gray-100 p-3 text-[13px] text-gray-900 [overflow-wrap:anywhere]'

/** Pourquoi un contrôle ne s'applique pas. */
export function NaReasonNote({ assessment }: { assessment: Pick<ControlAssessment, 'conformity_level' | 'na_reason' | 'na_details'> }): JSX.Element | null {
  if (assessment.conformity_level !== 'na' || !assessment.na_reason) return null
  return (
    <div className={BLOCK}>
      <p className="font-semibold">{NA_REASONS.find((r) => r.value === assessment.na_reason)?.label}</p>
      {assessment.na_details && <p className="whitespace-pre-wrap">{assessment.na_details}</p>}
    </div>
  )
}

/** Ce que l'auditeur dit au relecteur : motif « non applicable » et preuve absente. */
export function SubmissionNotes({ assessment }: { assessment: Pick<ControlAssessment, 'id' | 'conformity_level' | 'na_reason' | 'na_details'> }): JSX.Element {
  const gap = useAssessmentGap(assessment.id)
  return (
    <>
      <NaReasonNote assessment={assessment} />
      {gap && (
        <div className={BLOCK}>
          <p className="font-semibold">Soumis sans : {gap.evidence_names.join(', ')}</p>
          <p>{EVIDENCE_GAP_REASONS.find((r) => r.value === gap.reason)?.label}{gap.details ? `. ${gap.details}` : ''}</p>
        </div>
      )}
    </>
  )
}
