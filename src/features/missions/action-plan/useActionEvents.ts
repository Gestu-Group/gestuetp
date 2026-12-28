import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { CorrectiveActionEvent, CorrectiveActionProof } from '../../../types/database.types'

export type ActionEvent = CorrectiveActionEvent & { proofs: CorrectiveActionProof[] }

export interface ActionEventsState {
  events: ActionEvent[]
  loading: boolean
  error: boolean
  retry: () => void
}

/** Échanges d'une action, du plus ancien au plus récent. `version` change quand l'action est modifiée. */
export function useActionEvents(actionId: string | undefined, version: string | undefined): ActionEventsState {
  const [events, setEvents] = useState<ActionEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  useEffect(() => {
    setEvents([])
    if (!actionId) { setLoading(false); return }
    const ac = new AbortController()
    setLoading(true)
    void (async (): Promise<void> => {
      const { data, error: failure } = await supabase.from('corrective_action_events').select('*, proofs:corrective_action_proofs(*)')
        .eq('action_id', actionId).order('created_at').abortSignal(ac.signal).returns<ActionEvent[]>()
      if (ac.signal.aborted) return
      if (failure) console.error('useActionEvents:', failure.message)
      setEvents(data ?? [])
      setError(Boolean(failure))
      setLoading(false)
    })()
    return () => ac.abort()
  }, [actionId, version, attempt])

  return { events, loading, error, retry }
}
