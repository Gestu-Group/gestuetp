import { useCallback, useEffect, useState } from 'react'
import { fetchClientInterviews, type ClientInterview } from '../interviews'

export interface ClientInterviewsApi {
  interviews: ClientInterview[]
  loading: boolean
  error: boolean
  refetch: () => void
}

export function useClientInterviews(missionId: string | undefined): ClientInterviewsApi {
  const [state, setState] = useState<Omit<ClientInterviewsApi, 'refetch'>>({ interviews: [], loading: true, error: false })
  const [refreshKey, setRefreshKey] = useState(0)
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])

  useEffect(() => {
    if (!missionId) return
    const ac = new AbortController()
    setState((s) => ({ ...s, loading: true, error: false }))
    fetchClientInterviews(missionId, ac.signal)
      .then((interviews) => { if (!ac.signal.aborted) setState({ interviews, loading: false, error: false }) })
      .catch((err: unknown) => {
        if (ac.signal.aborted) return
        console.error('useClientInterviews:', err instanceof Error ? err.message : err)
        setState({ interviews: [], loading: false, error: true })
      })
    return () => ac.abort()
  }, [missionId, refreshKey])

  return { ...state, refetch }
}
