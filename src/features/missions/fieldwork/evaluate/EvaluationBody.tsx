import type { AssessmentWithControl } from '../../useAuditorAssessments'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { TEXT_LINK } from '../../frame/frameStyles'
import { AiPreAnalysisSection } from '../AiPreAnalysisSection'
import { CoherenceBannerConnected } from '../CoherenceBanner'
import { ObservationNotice } from '../ObservationNotice'
import type { ProofSources } from '../findings/FindingExtras'
import { FindingsEditor } from '../findings/FindingsEditor'
import { AnswerChoices } from './AnswerChoices'
import { ConclusionBar } from './ConclusionBar'
import { DeclineNotice } from './DeclineNotice'
import { NaReasonFields } from './NaReasonFields'
import { ReturnedBlock } from './ReturnedBlock'
import { deducedLevel, type Answer } from './answer'
import type { Correction } from './useCorrection'
import type { Evaluation } from './useEvaluation'

interface EvaluationBodyProps {
  assessment: AssessmentWithControl
  evaluation: Evaluation
  loading: boolean
  busy: boolean
  /** Les preuves attendues sont connues : la soumission directe est possible. */
  canSubmit: boolean
  waiting: boolean
  answers: Answer[]
  numbers: boolean
  showErrors: boolean
  correction: Correction
  proofs: ProofSources
  onAnswer: (answer: Answer) => void
  onNothingAndSubmit: () => void
  onChangeAnswer: () => void
}

/** La question, puis ce que l'auditeur a répondu. */
export function EvaluationBody({ assessment, evaluation, loading, busy, canSubmit, waiting, answers, numbers, showErrors, correction, proofs, onAnswer, onNothingAndSubmit, onChangeAnswer }: EvaluationBodyProps): JSX.Element {
  const { kind, level, form, findingsHook } = evaluation
  const ai = (
    <AiPreAnalysisSection assessment={assessment} observations={form.observations} evidenceNotes={form.evidenceNotes} addFindings={evaluation.addFindings}
      conformityLevel={form.conformityLevel} onConformityChange={form.setConformityLevel} />
  )
  const na = <NaReasonFields reason={form.naReason} details={form.naDetails} showErrors={showErrors} onReason={form.setNaReason} onDetails={form.setNaDetails} />

  return (
    <div className="space-y-5">
      <ObservationNotice assessmentId={assessment.id} status={assessment.status} />
      {assessment.status === 'rejected' && <ReturnedBlock assessmentId={assessment.id} correction={correction.text} onCorrection={correction.set} />}
      <DeclineNotice assessmentId={assessment.id} />
      {loading ? <p className="text-[13px] text-gray-700">Chargement...</p>
        : findingsHook.loadFailed ? <button type="button" className={SECONDARY_BUTTON} onClick={() => void findingsHook.refetch()}>Réessayer</button>
        : kind === 'none' ? !waiting && <AnswerChoices answers={answers} busy={busy} canSubmit={canSubmit} numbers={numbers} onAnswer={onAnswer} onNothingAndSubmit={onNothingAndSubmit}>{ai}</AnswerChoices>
          : (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-gray-900">Ce que vous avez constaté</h3>
                <button type="button" className={TEXT_LINK} disabled={busy} onClick={onChangeAnswer}>Changer de réponse</button>
              </div>
              {kind === 'nothing' && <p className="rounded-lg border border-gray-400 p-4 text-[13px]"><strong className="block font-semibold text-gray-900">Rien à signaler</strong><span className="text-gray-700">Ce contrôle sera soumis comme conforme.</span></p>}
              {kind === 'na' && na}
              {kind === 'findings' && (
                <>
                  <FindingsEditor assessment={assessment} evaluation={evaluation} proofs={proofs} showErrors={showErrors} />
                  <ConclusionBar level={level} deduced={deducedLevel(findingsHook.findings)} onChange={form.setConformityLevel} />
                  {level === 'na' && na}
                  {ai}
                </>
              )}
              <CoherenceBannerConnected controlId={assessment.control_id} conformityLevel={level} onAlign={kind === 'findings' ? form.setConformityLevel : undefined} />
            </section>
          )}
    </div>
  )
}
