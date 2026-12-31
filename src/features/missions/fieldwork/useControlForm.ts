import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAutosave } from '../../../hooks/useAutosave'
import type { NaReason } from '../../../types/database.types'

export interface ControlFormValues {
  evidence_notes: string
  observations: string
  conformity_level: string | null
  na_reason: NaReason | null
  na_details: string | null
}

export type SaveControlForm = (id: string, data: ControlFormValues, opts?: { silent?: boolean }) => Promise<boolean>

interface ControlFormSource {
  id: string
  evidence_notes: string | null
  observations: string | null
  conformity_level: string | null
  na_reason?: NaReason | null
  na_details?: string | null
}

/**
 * Saisie d'un contrôle et sa sauvegarde automatique.
 * L'appelant DOIT recréer le composant à chaque contrôle (`key={assessment.id}`) : sinon la
 * saisie en attente d'un contrôle peut être enregistrée sur le suivant.
 */
export function useControlForm(assessment: ControlFormSource, onSave: SaveControlForm, readOnly: boolean) {
  const [observations] = useState(assessment.observations ?? '')
  const [evidenceNotes] = useState(assessment.evidence_notes ?? '')
  const [conformityLevel, setConformityLevel] = useState<string | null>(assessment.conformity_level ?? null)
  const [naReason, setNaReason] = useState<NaReason | null>(assessment.na_reason ?? null)
  const [naDetails, setNaDetails] = useState(assessment.na_details ?? '')

  const formData = useMemo<ControlFormValues>(() => ({
    evidence_notes: evidenceNotes, observations, conformity_level: conformityLevel, na_reason: naReason, na_details: naDetails,
  }), [evidenceNotes, observations, conformityLevel, naReason, naDetails])

  const { status, lastSavedAt, flush } = useAutosave({
    value: formData,
    onSave: useCallback(
      (data: ControlFormValues) => onSave(assessment.id, data, { silent: true }),
      [assessment.id, onSave],
    ),
    disabled: readOnly,
  })

  // En quittant le contrôle, enregistrer la saisie en attente.
  const flushRef = useRef<() => void>(() => {})
  useEffect(() => {
    flushRef.current = readOnly ? () => {} : () => { void flush() }
  }, [flush, readOnly])
  useEffect(() => () => { flushRef.current() }, [])

  // En lecture seule, afficher la base. En saisie, l'écran fait foi : une sauvegarde qui se
  // termine ne remplace pas ce qui a été tapé entre-temps.
  const shown = readOnly
    ? { evidence_notes: assessment.evidence_notes ?? '', observations: assessment.observations ?? '', conformity_level: assessment.conformity_level, na_reason: assessment.na_reason ?? null, na_details: assessment.na_details ?? '' }
    : formData

  return {
    observations: shown.observations,
    evidenceNotes: shown.evidence_notes,
    conformityLevel: shown.conformity_level,
    naReason: shown.na_reason,
    naDetails: shown.na_details ?? '',
    setConformityLevel,
    setNaReason,
    setNaDetails,
    formData,
    autosave: { status, lastSavedAt, flush },
  }
}
