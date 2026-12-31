import { useState } from 'react'
import { useToast } from '../../../../hooks/useToast'
import type { AssessmentWithControl } from '../../useAuditorAssessments'
import type { ConformityLevel } from '../../mission-constants'
import type { ControlEvidence } from '../evidence/useControlEvidence'
import { getIncoherenceMessage } from '../findings/conformityRules'
import { showFirstError } from '../showFirstError'
import type { AssessmentActions, GapInput } from '../useAssessmentActions'
import type { ControlFormValues } from '../useControlForm'
import { findingGaps } from './answer'
import type { Evaluation } from './useEvaluation'

interface Draft { values: ControlFormValues; reason: string | null }

export interface Submission {
  busy: boolean
  /** Un essai a échoué : signaler ce qui manque dans les champs. */
  tried: boolean
  asking: 'justification' | 'evidence' | null
  message: string
  submit: (values?: ControlFormValues) => Promise<void>
  justify: (reason: string) => Promise<void>
  explain: (gap: GapInput) => Promise<void>
  cancel: () => void
}

interface Args {
  assessment: AssessmentWithControl
  evaluation: Evaluation
  evidence: ControlEvidence
  actions: AssessmentActions
  /** Contrôle renvoyé : ce que l'auditeur a corrigé. */
  correction: string
  onSubmitted: () => void
}

/** Soumission d'un contrôle : ce qui manque, l'écart à confirmer, la preuve absente, puis l'envoi. */
export function useSubmission({ assessment, evaluation, evidence, actions, correction, onSubmitted }: Args): Submission {
  const toast = useToast()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [asking, setAsking] = useState<Submission['asking']>(null)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const { findings, loading, loadFailed } = evaluation.findingsHook

  const refuse = (text: string): void => { setTried(true); toast.warn(text) }
  // Les champs portent déjà leur message.
  const point = (): void => { setTried(true); showFirstError() }

  const send = async ({ values, reason }: Draft, gap?: GapInput): Promise<void> => {
    setBusy(true)
    const saved = await evaluation.saveNow(values)
    if (saved) evaluation.markSent(true)
    const ok = saved && await actions.submit(assessment.id, {
      conformity_override_reason: reason, missing_evidence: gap,
      ...(assessment.status === 'rejected' && correction.trim() ? { correction_note: correction.trim() } : {}),
    })
    setBusy(false)
    setAsking(null)
    if (!ok) { evaluation.markSent(false); evidence.refetch(); return }
    onSubmitted()
  }

  const checkEvidence = async (d: Draft): Promise<void> => {
    if (d.values.conformity_level === 'na' || evidence.missing.length === 0) return send(d)
    setDraft(d)
    setAsking('evidence')
  }

  const submit = async (values = evaluation.values): Promise<void> => {
    // Tant que tout n'est pas chargé, une soumission pourrait partir sans les constats ou sans l'avertissement.
    if (busy || asking) return
    if (loading || evidence.loading) { toast.warn('Ce contrôle se charge encore. Réessayez dans un instant.'); return }
    if (loadFailed) return refuse('Vos constats ne se chargent pas. Réessayez dans un instant.')
    if (evidence.failed) return refuse('Les preuves ne se chargent pas. Réessayez dans un instant.')
    if (!values.conformity_level) return refuse('Dites d’abord ce que vous avez constaté.')
    if (values.conformity_level === 'na' && (!values.na_reason || !values.na_details?.trim())) return point()
    if (findings.some((f) => findingGaps(f).length > 0)) return point()
    const d: Draft = { values, reason: null }
    // Cast : la conclusion vient toujours des cinq niveaux proposés à l'écran.
    if (getIncoherenceMessage(values.conformity_level as ConformityLevel, findings) !== null && findings.length > 0) {
      setDraft(d)
      setAsking('justification')
      return
    }
    await checkEvidence(d)
  }

  return {
    busy, tried, asking, submit,
    message: getIncoherenceMessage(evaluation.level as ConformityLevel | null, findings) ?? '',
    justify: async (reason) => { if (draft) { setAsking(null); await checkEvidence({ ...draft, reason: reason || null }) } },
    explain: async (gap) => { if (draft) await send(draft, gap) },
    cancel: () => setAsking(null),
  }
}
