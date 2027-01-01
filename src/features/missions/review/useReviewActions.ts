import { useCallback, useState } from 'react'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'
import { saveReturnDraft } from './returnDrafts'

export interface ControlReturn { assessment_id: string; comment: string }

export interface ReviewActions {
  busy: boolean
  error: string | null
  clearError: () => void
  approve: (assessmentId: string) => Promise<boolean>
  /** Valide chaque contrôle ; renvoie ceux qui ne l'ont pas été. */
  approveAll: (assessmentIds: string[]) => Promise<string[]>
  /** Seuls ces contrôles redeviennent modifiables. Tout est renvoyé, ou rien. */
  giveBack: (returns: ControlReturn[]) => Promise<boolean>
  requestAgreement: () => Promise<boolean>
  agree: (read: { controls: number; score: number | null; comment: string }) => Promise<boolean>
}

const RETRY = 'Le service ne répond pas. Réessayez dans un instant.'
const AT_ONCE = 4

/** Décisions de relecture. Le serveur vérifie le rôle, l'étape et l'état des contrôles. */
export function useReviewActions(missionId: string): ReviewActions {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const call = useCallback(async (name: string, body: Record<string, unknown>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    const res = await invokeEdgeFunction(name, body)
    setBusy(false)
    if (!res.ok) setError(res.status && res.error ? res.error : RETRY)
    return res.ok
  }, [])

  return {
    busy, error,
    clearError: useCallback(() => setError(null), []),
    approve: useCallback((id) => call('review-assessment', { assessment_id: id, decision: 'approved', comment: null }), [call]),
    approveAll: useCallback(async (ids) => {
      setBusy(true)
      setError(null)
      const left: string[] = []
      for (let i = 0; i < ids.length; i += AT_ONCE) {
        const part = ids.slice(i, i + AT_ONCE)
        const results = await Promise.all(part.map((id) => invokeEdgeFunction('review-assessment', { assessment_id: id, decision: 'approved', comment: null })))
        results.forEach((r, n) => { if (!r.ok) left.push(part[n]) })
      }
      setBusy(false)
      return left
    }, []),
    giveBack: useCallback(async (returns) => {
      const ok = await call('return-to-fieldwork', { mission_id: missionId, returns })
      if (ok) returns.forEach((r) => saveReturnDraft(r.assessment_id, ''))
      return ok
    }, [call, missionId]),
    requestAgreement: useCallback(() => call('review-assessment', { mission_id: missionId, agreement: 'request' }), [call, missionId]),
    agree: useCallback(({ controls, score, comment }) => call('review-assessment', { mission_id: missionId, agreement: 'give', controls, score, comment: comment.trim() || null }), [call, missionId]),
  }
}
