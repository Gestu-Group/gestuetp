import { useCallback, useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import type { Document } from '../../../../types/database.types'
import type { AssessmentWithControl } from '../../useAuditorAssessments'
import type { MissionDetail } from '../../useMissionDetail'
import { TEXT_LINK } from '../../frame/frameStyles'
import { canAwait, useControlEvidence } from '../evidence/useControlEvidence'
import type { WorkItem } from '../fieldworkModel'
import { ConformityJustificationModal } from '../findings/ConformityJustificationModal'
import type { AssessmentActions } from '../useAssessmentActions'
import { useInterviewNotesForControl } from '../right-rail/useInterviewNotesForControl'
import { ControlSide } from '../side/ControlSide'
import { useAssessmentHistory } from '../versions/useAssessmentHistory'
import { ControlHeading } from './ControlHeading'
import { EvaluationBody } from './EvaluationBody'
import { MissingEvidenceDialog } from './MissingEvidenceDialog'
import { SubmitBar } from './SubmitBar'
import { answersFor, findingType, type Answer } from './answer'
import { useAnswerKeys, useNumberKeysPreference } from './useAnswerKeys'
import { useCorrection } from './useCorrection'
import { useEvaluation } from './useEvaluation'
import { useSubmission } from './useSubmission'
import { WaitingBlock } from './WaitingBlock'

/** Actions de la saisie affichée, pour les raccourcis clavier de l'onglet. */
export interface EditorActions { save: () => Promise<boolean>; submit: () => void }

export interface EditableControlProps {
  mission: MissionDetail
  item: WorkItem
  assessment: AssessmentWithControl
  actions: AssessmentActions
  focused: boolean
  hasNext: boolean
  register: (actions: EditorActions | null) => void
  onSubmitted: () => void
  onNext: () => void
  onWaitChanged: () => void
  onOpenDocument: (doc: Document) => void
  onShowShortcuts: () => void
}

/** Un contrôle à évaluer : la saisie au centre, ses preuves et son contexte à droite. */
export function EditableControl({ mission, item, assessment, actions, focused, hasNext, register, onSubmitted, onNext, onWaitChanged, onOpenDocument, onShowShortcuts }: EditableControlProps): JSX.Element {
  const evidence = useControlEvidence(mission.id, assessment.control_id, assessment.id)
  const notes = useInterviewNotesForControl(mission.id, assessment.control_id, item.code)
  const history = useAssessmentHistory(assessment.id)
  const evaluation = useEvaluation(assessment, actions)
  const correction = useCorrection(assessment.id)
  const submission = useSubmission({ assessment, evaluation, evidence, actions, correction: correction.text, onSubmitted: () => { correction.clear(); onSubmitted() } })
  const [numbers] = useNumberKeysPreference()
  const [resetting, setResetting] = useState(false)
  const [working, setWorking] = useState(false)
  const waiting = item.status === 'waiting'
  const loading = evaluation.findingsHook.loading || evaluation.templatesLoading
  const answers = answersFor(evaluation.templates)

  const answer = async (a: Answer): Promise<void> => {
    if (working) return
    if (a.kind === 'nothing') { evaluation.form.setConformityLevel('c'); return }
    if (a.kind === 'na') { evaluation.form.setConformityLevel('na'); return }
    setWorking(true)
    const type = findingType(a.kind === 'template' ? a.template.classification : 'minor_nc')
    await evaluation.addFinding({ classification: type.value, priority: type.priority, description: a.kind === 'template' ? a.template.description : '' })
    setWorking(false)
  }
  const reset = async (): Promise<void> => { setWorking(true); await evaluation.resetAnswer(); setWorking(false); setResetting(false) }
  const onNumber = useRef<(i: number) => void>(() => {})
  useEffect(() => { onNumber.current = (i) => void answer(answers[i]) })
  useAnswerKeys(numbers && !waiting && !loading && !submission.busy && !evaluation.findingsHook.loadFailed && evaluation.kind === 'none', answers.length, useCallback((i) => onNumber.current(i), []))

  // Les raccourcis agissent toujours sur la dernière saisie, sans se réinscrire à chaque frappe.
  const latest = useRef<EditorActions>({ save: () => Promise.resolve(true), submit: () => {} })
  useEffect(() => {
    // Pendant l'envoi, la soumission enregistre déjà la saisie et annonce elle-même un échec.
    latest.current = { save: () => (submission.busy ? Promise.resolve(true) : evaluation.saveDraft()), submit: () => { if (!waiting) void submission.submit() } }
  })
  useEffect(() => {
    register({ save: () => latest.current.save(), submit: () => latest.current.submit() })
    return () => register(null)
  }, [register])

  const wait = async (): Promise<void> => { if (await evaluation.saveDraft() && await evidence.waitForClient(evidence.missing.filter(canAwait))) { submission.cancel(); onWaitChanged() } }
  const answered = evaluation.kind !== 'none'
  const error = (actions.error?.id === assessment.id ? actions.error.message : null) ?? evaluation.findingsHook.error

  return (
    <>
      <section aria-label="Contrôle ouvert" className="min-w-0 rounded-xl border border-gray-200 bg-white">
        <div className="space-y-5 p-5">
          <ControlHeading item={item} focused={focused} />
          {error && <ErrorAlert message={error} />}
          {waiting && <WaitingBlock missionId={mission.id} assessmentId={assessment.id} client={mission.client.name} items={evidence.items} onResumed={onWaitChanged} />}
          {/* Rien ne se tape pendant l'envoi : le texte partirait vers un contrôle déjà soumis. */}
          <fieldset disabled={submission.busy} className="min-w-0">
          <EvaluationBody assessment={assessment} evaluation={evaluation} loading={loading} busy={working || submission.busy} canSubmit={!evidence.loading} waiting={waiting} answers={answers} numbers={numbers}
            showErrors={submission.tried} correction={correction} proofs={{ documents: [...evidence.items.flatMap((i) => i.documents), ...evidence.others], interviews: notes.snippets }}
            onAnswer={(a) => void answer(a)} onNothingAndSubmit={() => { evaluation.form.setConformityLevel('c'); void submission.submit({ ...evaluation.values, conformity_level: 'c' }) }}
            onChangeAnswer={() => (evaluation.findingsHook.findings.length > 0 ? setResetting(true) : void reset())} />
          </fieldset>
          <p className="hidden border-t border-gray-200 pt-3 text-[13px] text-gray-700 lg:block">Au clavier : {!answered && numbers && !waiting ? `1 à ${Math.min(answers.length, 9)} pour répondre, ` : ''}{!waiting && 'Ctrl + Entrée pour soumettre, '}Ctrl + J pour le contrôle suivant. <button type="button" className={TEXT_LINK} onClick={onShowShortcuts}>Tous les raccourcis</button></p>
        </div>
        {waiting ? hasNext && <SubmitBar state={evaluation.saveState} savedAt={evaluation.savedAt} label="Contrôle suivant" busy={false} onSubmit={onNext} onRetry={() => void evaluation.saveDraft()} />
          : answered && (
            <SubmitBar state={evaluation.saveState} savedAt={evaluation.savedAt} busy={submission.busy || evidence.loading} label={assessment.status === 'rejected' ? 'Soumettre à nouveau' : hasNext ? 'Soumettre et passer au suivant' : 'Soumettre'}
              onSubmit={() => void submission.submit()} onRetry={() => void evaluation.saveDraft()} />
          )}
      </section>
      <ControlSide mission={mission} assessment={assessment} evidence={evidence} notes={notes.snippets} history={history} evaluation={evaluation} waiting={waiting} onOpenDocument={onOpenDocument} onWaiting={onWaitChanged} />

      <ConfirmDialog open={resetting} title="Changer de réponse ?" confirmLabel="Supprimer et changer" cancelLabel="Garder ma réponse" variant="danger" busy={working}
        message="Les constats saisis sur ce contrôle seront supprimés." onClose={() => setResetting(false)} onConfirm={() => void reset()} />
      <ConformityJustificationModal open={submission.asking === 'justification'} incoherenceMessage={submission.message} saving={submission.busy} onConfirm={(r) => void submission.justify(r)} onCancel={submission.cancel} />
      {submission.asking === 'evidence' && (
        <MissingEvidenceDialog missing={evidence.missing} reviewer={reviewerName(mission, assessment)} busy={submission.busy || evidence.busy} canWait={evidence.missing.some(canAwait)}
          onWait={() => void wait()} onSubmit={(gap) => void submission.explain(gap)} onClose={submission.cancel} />
      )}
    </>
  )
}

/** Le chef de mission relit, sauf ses propres contrôles, relus par l'associé. */
function reviewerName(mission: MissionDetail, assessment: AssessmentWithControl): string | null {
  const who = mission.lead_auditor_user?.id === assessment.auditor_id ? mission.associate_user : mission.lead_auditor_user
  return who ? `${who.first_name} ${who.last_name}` : null
}
