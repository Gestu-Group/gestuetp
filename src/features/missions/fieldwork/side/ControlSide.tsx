import type { ReactNode } from 'react'
import type { Document } from '../../../../types/database.types'
import type { AssessmentWithControl } from '../../useAuditorAssessments'
import type { MissionDetail } from '../../useMissionDetail'
import { PolicyEvidencePanel } from '../../../policy/PolicyEvidencePanel'
import { EvidenceCard } from '../evidence/EvidenceCard'
import type { ControlEvidence } from '../evidence/useControlEvidence'
import type { Evaluation } from '../evaluate/useEvaluation'
import { DiscussionTab } from '../right-rail/DiscussionTab'
import { useControlComments } from '../right-rail/useControlComments'
import { useControlContext } from '../right-rail/useControlContext'
import type { InterviewNoteSnippet } from '../right-rail/useInterviewNotesForControl'
import { HistoryPanel } from '../versions/HistoryPanel'
import type { AssessmentHistory } from '../versions/useAssessmentHistory'
import { ReviewPreviousPanel } from '../review/ReviewPreviousPanel'
import { useReviewBaseline } from '../review/useReviewBaseline'
import { ClientAnswers, InterviewNotes } from './ContextLists'
import { FoldRow } from './FoldRow'

interface ControlSideProps {
  mission: MissionDetail
  assessment: AssessmentWithControl
  evidence: ControlEvidence
  notes: InterviewNoteSnippet[]
  history: AssessmentHistory
  /** Absente : contrôle en lecture seule. */
  evaluation?: Evaluation
  waiting?: boolean
  onOpenDocument: (doc: Document) => void
  onWaiting?: () => void
}

/** Colonne de droite : les preuves, puis le reste en lignes repliées. */
export function ControlSide({ mission, assessment, evidence, notes, history, evaluation, waiting = false, onOpenDocument, onWaiting }: ControlSideProps): JSX.Element {
  const { cadrageAnswers } = useControlContext(mission.id, assessment.control_id)
  const { previous, setDelta } = useReviewBaseline(mission.id, assessment.control_id)
  const comments = useControlComments(mission.id, assessment.control_id)
  const year = previous?.closedAt ? new Date(previous.closedAt).getFullYear() : null
  const row = (title: string, count: string | null, content: ReactNode): JSX.Element => <FoldRow title={title} count={count}>{content}</FoldRow>

  return (
    <aside aria-label="Preuves et contexte" className="min-w-0 space-y-4">
      <EvidenceCard evidence={evidence} editable={evaluation !== undefined} waiting={waiting} onOpen={onOpenDocument} onWaiting={() => onWaiting?.()} />
      <PolicyEvidencePanel controlId={assessment.control_id} />
      <div className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
        {cadrageAnswers.length > 0 && row('Réponses du client', String(cadrageAnswers.length), <ClientAnswers answers={cadrageAnswers} />)}
        {notes.length > 0 && row('Notes d’entretien', String(notes.length), <InterviewNotes notes={notes} />)}
        {previous && row('Mission précédente', year ? String(year) : null, (
          <ReviewPreviousPanel previous={previous} assessmentId={assessment.id} initialDelta={assessment.review_delta} hasCurrentFindings={(evaluation?.findingsHook.findings.length ?? 0) > 0} readOnly={!evaluation}
            onConformityChange={(level) => evaluation?.form.setConformityLevel(level)} copyFindings={async (f) => evaluation?.addFindings(f.map((x) => ({ ...x, ai_generated: false }))) ?? 0} setDelta={setDelta} />
        ))}
        {row('Échanges de l’équipe', comments.unreadCount > 0 ? `${comments.unreadCount} non ${comments.unreadCount > 1 ? 'lus' : 'lu'}` : comments.comments.length > 0 ? String(comments.comments.length) : null, <DiscussionTab hook={comments} />)}
        {(assessment.status !== 'draft' || history.versions.length > 0) && row('Historique', history.versions.length > 1 ? `${history.versions.length} versions` : null, <HistoryPanel history={history} />)}
      </div>
    </aside>
  )
}
