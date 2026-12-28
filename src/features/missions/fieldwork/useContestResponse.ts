import { useCallback, useEffect, useState } from 'react'
import { useLatestContest, type ContestSummary } from '../client-review/useResultContests'

const storageKey = (contestId: string): string => `gestu:contest-response:${contestId}`

function readDraft(contestId: string): string | null {
  try { return sessionStorage.getItem(storageKey(contestId)) } catch { return null }
}

export interface ContestResponseApi {
  contest: ContestSummary | null
  error: boolean
  text: string
  setText: (value: string) => void
  clearDraft: () => void
}

/** Réponse au client en cours de rédaction, gardée si l'on passe à un autre contrôle avant de soumettre. */
export function useContestResponse(assessmentId: string): ContestResponseApi {
  const { contest, error } = useLatestContest(assessmentId)
  const [text, setLocal] = useState('')

  useEffect(() => { if (contest) setLocal(readDraft(contest.id) ?? contest.response ?? '') }, [contest])

  const setText = (value: string): void => {
    setLocal(value)
    if (contest) try { sessionStorage.setItem(storageKey(contest.id), value) } catch { /* stockage indisponible */ }
  }
  const clearDraft = useCallback((): void => {
    if (contest) try { sessionStorage.removeItem(storageKey(contest.id)) } catch { /* stockage indisponible */ }
  }, [contest])
  return { contest, error, text, setText, clearDraft }
}
