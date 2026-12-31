import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import type { Document } from '../../../types/database.types'
import type { AssessmentWithControl } from '../useAuditorAssessments'
import type { MissionDetail } from '../useMissionDetail'
import { ControlReviewActions, type ReviewerRole } from './ControlReviewActions'
import { ControlReviewView } from './ControlReviewView'
import { ControlHeading } from './evaluate/ControlHeading'
import { useControlEvidence } from './evidence/useControlEvidence'
import { useAssessmentFindings } from './findings/useAssessmentFindings'
import type { WorkItem } from './fieldworkModel'
import { ObservationNotice } from './ObservationNotice'
import { useInterviewNotesForControl } from './right-rail/useInterviewNotesForControl'
import { ControlSide } from './side/ControlSide'
import type { AssessmentActions } from './useAssessmentActions'

interface ReadOnlyControlProps {
  mission: MissionDetail
  item: WorkItem
  assessment: AssessmentWithControl
  actions: AssessmentActions
  focused: boolean
  reviewerRole: ReviewerRole
  onOpenDocument: (doc: Document) => void
}

export function ReadOnlyControl({ mission, item, assessment, actions, focused, reviewerRole, onOpenDocument }: ReadOnlyControlProps): JSX.Element {
  const evidence = useControlEvidence(mission.id, assessment.control_id, assessment.id)
  const notes = useInterviewNotesForControl(mission.id, assessment.control_id, item.code)
  const findingsHook = useAssessmentFindings(assessment.id)
  const { status } = assessment
  const toReview = !item.mine && reviewerRole !== 'none' && (status === 'submitted' || status === 'in_review')
  return (
    <>
      <section aria-label="Contrôle ouvert" className="min-w-0 rounded-xl border border-gray-200 bg-white">
        <div className="space-y-5 p-5">
          <ControlHeading item={item} focused={focused} />
          {!item.mine && item.auditor && <p className="text-[13px] text-gray-800">Évalué par <strong className="font-semibold">{item.auditor}</strong>.</p>}
          {actions.error?.id === assessment.id && <ErrorAlert message={actions.error.message} />}
          <ObservationNotice assessmentId={assessment.id} status={status} />
          {!item.mine && status === 'rejected' && <p className="text-[13px] text-gray-800">{item.auditor ?? 'L’auditeur'} corrige ce contrôle.</p>}
          <ControlReviewView assessment={assessment} findingsHook={findingsHook} />
        </div>
        {toReview && <ControlReviewActions assessmentId={assessment.id} reviewerRole={reviewerRole} leadApproved={status === 'in_review'} onReview={actions.review} />}
      </section>
      <ControlSide mission={mission} assessment={assessment} evidence={evidence} notes={notes.snippets} onOpenDocument={onOpenDocument} />
    </>
  )
}
