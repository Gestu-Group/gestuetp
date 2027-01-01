import type { ReactNode } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import type { Document } from '../../../types/database.types'
import type { AssessmentWithControl } from '../useAuditorAssessments'
import type { MissionDetail } from '../useMissionDetail'
import { ControlReviewView } from './ControlReviewView'
import { ControlHeading } from './evaluate/ControlHeading'
import { useControlEvidence } from './evidence/useControlEvidence'
import { useAssessmentFindings } from './findings/useAssessmentFindings'
import type { WorkItem } from './fieldworkModel'
import { ObservationNotice } from './ObservationNotice'
import { useInterviewNotesForControl } from './right-rail/useInterviewNotesForControl'
import { ControlSide } from './side/ControlSide'
import { ChangesBlock } from './versions/ChangesBlock'
import { useAssessmentHistory } from './versions/useAssessmentHistory'

interface ReadOnlyControlProps {
  mission: MissionDetail
  item: WorkItem
  assessment: AssessmentWithControl
  error?: string | null
  focused: boolean
  /** Au-dessus du contenu : pourquoi ce contrôle est ouvert. */
  notice?: ReactNode
  /** Décision attendue, sous le contenu. */
  footer?: ReactNode
  onOpenDocument: (doc: Document) => void
}

export function ReadOnlyControl({ mission, item, assessment, error, focused, notice, footer, onOpenDocument }: ReadOnlyControlProps): JSX.Element {
  const evidence = useControlEvidence(mission.id, assessment.control_id, assessment.id)
  const notes = useInterviewNotesForControl(mission.id, assessment.control_id, item.code)
  const findingsHook = useAssessmentFindings(assessment.id)
  const history = useAssessmentHistory(assessment.id)
  const { status } = assessment
  return (
    <>
      <section aria-label="Contrôle ouvert" className="min-w-0 rounded-xl border border-gray-200 bg-white">
        <div className="space-y-5 p-5">
          {notice}
          <ControlHeading item={item} focused={focused} />
          {!item.mine && item.auditor && <p className="text-[13px] text-gray-800">Évalué par <strong className="font-semibold">{item.auditor}</strong>.</p>}
          <ObservationNotice assessmentId={assessment.id} status={status} />
          {!item.mine && status === 'rejected' && <p className="text-[13px] text-gray-800">{item.auditor ?? 'L’auditeur'} corrige ce contrôle.</p>}
          {status !== 'draft' && status !== 'rejected' && <ChangesBlock history={history} />}
          <ControlReviewView assessment={assessment} findingsHook={findingsHook} />
        </div>
        {error && <div className="px-5 pb-4"><ErrorAlert message={error} /></div>}
        {footer}
      </section>
      <ControlSide mission={mission} assessment={assessment} evidence={evidence} notes={notes.snippets} history={history} onOpenDocument={onOpenDocument} />
    </>
  )
}
