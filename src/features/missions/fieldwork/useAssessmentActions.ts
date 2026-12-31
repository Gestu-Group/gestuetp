import { useCallback, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'
import type { ControlFormValues, SaveControlForm } from './useControlForm'
import type { EvidenceGapReason } from '../../../types/database.types'

export interface GapInput { reason: EvidenceGapReason; details: string }
export interface SubmitExtras {
  conformity_override_reason?: string | null
  missing_evidence?: GapInput
  correction_note?: string
}

export interface ActionError { id: string; message: string }

export interface AssessmentActions {
  saving: boolean
  /** Dernier refus, avec l'évaluation concernée : l'auditeur a pu en ouvrir une autre entre-temps. */
  error: ActionError | null
  clearError: () => void
  save: SaveControlForm
  submit: (id: string, extras: SubmitExtras) => Promise<boolean>
  review: (id: string, decision: 'approved' | 'rejected', comment: string) => Promise<boolean>
}

/** Enregistrement, soumission et relecture d'un contrôle. Le serveur décide des étapes. */
export function useAssessmentActions(refetch: () => void, patchLocal: (id: string, values: ControlFormValues) => void): AssessmentActions {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<ActionError | null>(null)
  const clearError = useCallback(() => setError(null), [])

  const save = useCallback<SaveControlForm>(async (id, data, opts) => {
    const { data: saved, error: failure } = await supabase.from('control_assessments').update({
      evidence_notes: data.evidence_notes || null,
      observations: data.observations || null,
      conformity_level: data.conformity_level || null,
      na_reason: data.na_reason,
      na_details: data.na_details || null,
    }).eq('id', id).select('id')
    // Aucune ligne modifiée : contrôle soumis ou réaffecté entre-temps, la base ne renvoie pas d'erreur.
    if (failure || (saved ?? []).length === 0) {
      console.error('save assessment:', failure?.message ?? 'contrôle non modifiable')
      if (!opts?.silent) setError({ id, message: failure ? 'Votre travail n’a pas été enregistré. Réessayez dans un instant.' : 'Ce contrôle n’est plus modifiable. Rechargez la page.' })
      return false
    }
    // Sans cela, revenir sur ce contrôle réafficherait (puis réenregistrerait) l'ancienne conclusion.
    patchLocal(id, data)
    return true
  }, [patchLocal])

  const call = useCallback(async (name: string, id: string, body: Record<string, unknown>, fallback: string): Promise<boolean> => {
    setSaving(true)
    setError(null)
    const res = await invokeEdgeFunction(name, body)
    setSaving(false)
    if (!res.ok) { setError({ id, message: res.status && res.error ? res.error : fallback }); return false }
    refetch()
    return true
  }, [refetch])

  const submit = useCallback((id: string, extras: SubmitExtras) =>
    call('submit-assessment', id, { assessment_id: id, ...extras }, 'Le contrôle n’a pas été soumis. Réessayez dans un instant.'), [call])
  const review = useCallback((id: string, decision: 'approved' | 'rejected', comment: string) =>
    call('review-assessment', id, { assessment_id: id, decision, comment: comment || null }, 'Votre décision n’a pas été enregistrée. Réessayez dans un instant.'), [call])

  return { saving, error, clearError, save, submit, review }
}
