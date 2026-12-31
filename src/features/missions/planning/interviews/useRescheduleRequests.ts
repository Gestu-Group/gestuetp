import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import { callPortal } from '../../../client-portal/missions/sendClientFiles'
import type { InterviewRescheduleRequest } from '../../../../types/database.types'

interface RescheduleRequests {
  /** Demandes en attente, par entretien. */
  requests: Map<string, InterviewRescheduleRequest>
  error: boolean
  /** Garde l'horaire et prévient le client. Rend un message en cas d'échec. */
  keep: (interviewId: string) => Promise<string | null>
}

/** Demandes d'un autre horaire faites par le client. `refreshOn` : relire quand les entretiens changent. */
export function useRescheduleRequests(missionId: string, refreshOn: unknown): RescheduleRequests {
  const [requests, setRequests] = useState<Map<string, InterviewRescheduleRequest>>(new Map())
  const [error, setError] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    const ac = new AbortController()
    supabase.from('interview_reschedule_requests').select('*').eq('mission_id', missionId).is('handled_at', null).abortSignal(ac.signal)
      .then(({ data, error: failure }) => {
        if (ac.signal.aborted) return
        if (failure) console.error('useRescheduleRequests:', failure.message)
        setError(failure !== null)
        if (!failure) setRequests(new Map((data ?? []).map((r) => [r.interview_id, r])))
      }, () => { if (!ac.signal.aborted) setError(true) })
    return () => ac.abort()
  }, [missionId, refreshOn, refreshKey])

  const keep = useCallback(async (interviewId: string): Promise<string | null> => {
    const { error: failure } = await callPortal('notify-interview', { interview_id: interviewId, event: 'kept' })
    setRefreshKey((k) => k + 1)
    return failure
  }, [])

  return { requests, error, keep }
}
