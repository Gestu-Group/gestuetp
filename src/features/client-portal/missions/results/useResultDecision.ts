import { useCallback, useState } from 'react'
import { invokeEdgeFunction } from '../../../../lib/invokeEdgeFunction'
import type { ClientResult } from './clientResults'

/** Messages techniques de la bibliothèque, en anglais, quand la fonction n'a pas pu répondre. */
export const TRANSPORT_ERROR = /Edge Function|Failed to|fetch/i

export type Decision = 'validate' | 'reserve' | 'contest'

export interface ResultDecisionApi {
  sending: boolean
  error: string | null
  /** Vrai si la décision est enregistrée. En cas d'échec, le texte saisi reste à l'écran. */
  send: (result: ClientResult, decision: Decision, text: string) => Promise<boolean>
  approveAll: (missionId: string, assessmentIds: string[]) => Promise<{ approved: number; skipped: number } | null>
  clearError: () => void
}

/** Décisions de l'approbateur : elles partent tout de suite et ne se reprennent pas. */
export function useResultDecision(): ResultDecisionApi {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const clearError = useCallback(() => setError(null), [])

  const call = useCallback(async <T,>(fn: string, body: Record<string, unknown>): Promise<T | null> => {
    setSending(true)
    setError(null)
    const res = await invokeEdgeFunction<T>(fn, body)
    setSending(false)
    if (res.ok && res.data) return res.data
    console.error(fn, res.error)
    setError(!res.error || TRANSPORT_ERROR.test(res.error) ? 'Le service ne répond pas. Réessayez dans un instant.' : res.error)
    return null
  }, [])

  const send = useCallback(async (result: ClientResult, decision: Decision, text: string): Promise<boolean> =>
    (await call('client-review-assessment', {
      assessment_id: result.id,
      // Le serveur refuse si l'équipe a renvoyé une autre version entre-temps.
      seen_contest_id: result.contests.at(-1)?.id ?? null,
      decision: decision === 'contest' ? 'rejected' : 'approved',
      with_reserve: decision === 'reserve',
      comment: decision === 'validate' ? null : text.trim(),
    })) !== null, [call])

  const approveAll = useCallback(async (missionId: string, assessmentIds: string[]): Promise<{ approved: number; skipped: number } | null> => {
    const data = await call<{ approved_ids: string[]; skipped_count: number }>('client-approve-results', { mission_id: missionId, assessment_ids: assessmentIds })
    return data ? { approved: data.approved_ids.length, skipped: data.skipped_count } : null
  }, [call])

  return { sending, error, send, approveAll, clearError }
}
