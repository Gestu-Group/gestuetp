import { useCallback, useMemo, useRef } from 'react'
import { useToast } from '../../../../hooks/useToast'
import type { FindingTemplate } from '../../../../types/database.types'
import type { AssessmentWithControl } from '../../useAuditorAssessments'
import { useAssessmentFindings, type AssessmentFinding, type FindingPatch, type NewFindingInput, type UseAssessmentFindingsReturn } from '../findings/useAssessmentFindings'
import { useFindingTemplates, type SaveTemplateInput } from '../findings/useFindingTemplates'
import type { AssessmentActions } from '../useAssessmentActions'
import { useControlForm, type ControlFormValues, type SaveControlForm } from '../useControlForm'
import { answerKind, deducedLevel, levelAfter, type AnswerKind } from './answer'
import type { SaveState } from './SubmitBar'

type Form = ReturnType<typeof useControlForm>

export interface Evaluation {
  kind: AnswerKind
  /** Conclusion affichée : choisie, sinon déduite des constats. */
  level: string | null
  values: ControlFormValues
  form: Form
  findingsHook: UseAssessmentFindingsReturn
  templates: FindingTemplate[]
  templatesLoading: boolean
  checklist: string[]
  saveState: SaveState
  savedAt: number | null
  addFinding: (input: NewFindingInput) => Promise<boolean>
  addFindings: (inputs: NewFindingInput[]) => Promise<number>
  editFinding: (finding: AssessmentFinding, patch: FindingPatch) => void
  removeFinding: (id: string) => Promise<void>
  /** Efface la réponse et ses constats, pour en donner une autre. */
  resetAnswer: () => Promise<boolean>
  saveTemplate: (input: SaveTemplateInput) => Promise<boolean>
  /** Enregistre tout, avec les valeurs données. */
  saveNow: (values: ControlFormValues) => Promise<boolean>
  /** Enregistre ce qui ne l'est pas encore : avant de quitter le contrôle, au clavier ou après un échec. */
  saveDraft: () => Promise<boolean>
  /** La base ne se modifie plus après l'envoi : ne pas rejouer l'enregistrement automatique. */
  markSent: (sent: boolean) => void
}

/** Saisie d'un contrôle : réponse, constats et conclusion déduite. */
export function useEvaluation(assessment: AssessmentWithControl, actions: AssessmentActions): Evaluation {
  const toast = useToast()
  const sent = useRef(false)
  const save = useCallback<SaveControlForm>((id, data, opts) => (sent.current ? Promise.resolve(true) : actions.save(id, data, opts)), [actions])
  const form = useControlForm(assessment, save, false)
  const findingsHook = useAssessmentFindings(assessment.id)
  const { templates, loading: templatesLoading, saveTemplate } = useFindingTemplates(assessment.control_id)
  const { findings } = findingsHook
  const { conformityLevel, setConformityLevel, setNaReason, setNaDetails, formData, autosave } = form
  const level = conformityLevel ?? deducedLevel(findings)
  const follow = (after: Pick<AssessmentFinding, 'classification'>[]): void => setConformityLevel(levelAfter(conformityLevel, findings, after))

  const addFinding = async (input: NewFindingInput): Promise<boolean> => {
    const created = await findingsHook.addFinding(input)
    if (created) follow([...findings, created])
    return created !== null
  }
  const addFindings = async (inputs: NewFindingInput[]): Promise<number> => {
    const added = await findingsHook.bulkInsertFromAi(inputs)
    if (added > 0) follow([...findings, ...inputs.map((i) => ({ classification: i.classification ?? 'observation' }))])
    return added
  }
  const editFinding = (finding: AssessmentFinding, patch: FindingPatch): void => {
    findingsHook.editFinding(finding.id, patch)
    if (patch.classification) follow(findings.map((f) => (f.id === finding.id ? { ...f, ...patch } : f)))
  }
  const removeFinding = async (id: string): Promise<void> => {
    if (await findingsHook.deleteFinding(id)) follow(findings.filter((f) => f.id !== id))
  }
  const resetAnswer = async (): Promise<boolean> => {
    if (findings.length > 0 && !(await findingsHook.deleteAll())) return false
    setConformityLevel(null)
    setNaReason(null)
    setNaDetails('')
    return true
  }
  const saveNow = async (values: ControlFormValues): Promise<boolean> => {
    if (await findingsHook.flush()) return actions.save(assessment.id, values)
    toast.error('Votre constat n’est pas enregistré, le contrôle n’est donc pas soumis. Réessayez dans un instant.')
    return false
  }
  const saveDraft = async (): Promise<boolean> => {
    const saved = await Promise.all([findingsHook.flush(), autosave.flush()])
    return saved.every(Boolean)
  }

  const states = [autosave.status === 'modified' ? 'saving' : autosave.status, findingsHook.textStatus]
  const saveState = (['error', 'saving', 'saved', 'idle'] as const).find((s) => states.includes(s)) ?? 'idle'
  const checklist = useMemo(() => (assessment.control.audit_checklist ?? []).map((i) => i.label).filter((l) => l?.trim()), [assessment.control.audit_checklist])

  return {
    kind: answerKind(conformityLevel, findings.length), level, values: { ...formData, conformity_level: level }, form, findingsHook, templates, templatesLoading, checklist,
    saveState, savedAt: Math.max(autosave.lastSavedAt ?? 0, findingsHook.lastSavedAt ?? 0) || null,
    addFinding, addFindings, editFinding, removeFinding, resetAnswer, saveTemplate, saveNow, saveDraft, markSent: (v) => { sent.current = v },
  }
}
