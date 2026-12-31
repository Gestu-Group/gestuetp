import { useCallback, useState } from 'react'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'

export interface Decision { decision: 'kept' | 'changed'; response: string; instruction: string }

export interface ObservationDecisionApi {
  saving: boolean
  error: string | null
  /** Vrai si la décision est enregistrée. En cas d'échec, les textes saisis restent à l'écran. */
  decide: (observationId: string, decision: Decision) => Promise<boolean>
}

export function useObservationDecision(): ObservationDecisionApi {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const decide = useCallback(async (observationId: string, { decision, response, instruction }: Decision): Promise<boolean> => {
    setSaving(true)
    setError(null)
    const res = await invokeEdgeFunction('review-assessment', {
      observation_id: observationId, decision, response: response.trim() || undefined, instruction: decision === 'changed' ? instruction.trim() : undefined,
    })
    setSaving(false)
    if (res.ok) return true
    console.error('review-assessment observation:', res.error)
    setError(res.status ? res.error ?? 'Décision non enregistrée.' : 'Le service ne répond pas. Réessayez dans un instant.')
    return false
  }, [])
  return { saving, error, decide }
}
