import { useState, useEffect } from 'react'
import { fetchClientInterviews, type ClientInterview } from '../interviews'

interface UseClientInterviewsReturn {
  interviews: ClientInterview[]
  loading: boolean
  error: boolean
}

export function useClientInterviews(missionId: string): UseClientInterviewsReturn {
  const [state, setState] = useState<UseClientInterviewsReturn>({ interviews: [], loading: true, error: false })

  useEffect(() => {
    const ac = new AbortController()
    setState({ interviews: [], loading: true, error: false })
    fetchClientInterviews(missionId, ac.signal)
      .then((interviews) => { if (!ac.signal.aborted) setState({ interviews, loading: false, error: false }) })
      .catch((err: unknown) => {
        if (ac.signal.aborted) return
        console.error('useClientInterviews:', err instanceof Error ? err.message : err)
        setState({ interviews: [], loading: false, error: true })
      })
    return () => ac.abort()
  }, [missionId])

  return state
}
