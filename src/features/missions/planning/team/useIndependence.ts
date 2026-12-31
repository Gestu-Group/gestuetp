import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import type { MissionIndependence, MissionIndependenceDecision } from '../../../../types/database.types'

interface Person { first_name: string; last_name: string }
export type RecordedDecision = MissionIndependenceDecision & { person: Person | null; decider: Person | null; replacement: Person | null }

export interface IndependenceApi {
  /** Le chef de mission et l'associé lisent tout ; les autres, seulement leur propre réponse. */
  answers: MissionIndependence[]
  decisions: RecordedDecision[]
  loading: boolean
  loaded: boolean
  error: boolean
  refetch: () => void
}

export function useIndependence(missionId: string, refreshOn?: unknown): IndependenceApi {
  const [data, setData] = useState<{ answers: MissionIndependence[]; decisions: RecordedDecision[] } | null>(null)
  const [error, setError] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])

  useEffect(() => {
    const ac = new AbortController()
    void (async (): Promise<void> => {
      const [answers, decisions] = await Promise.all([
        supabase.from('mission_independence').select('*').eq('mission_id', missionId).abortSignal(ac.signal),
        supabase.from('mission_independence_decisions')
          .select('*, person:users!mission_independence_decisions_user_id_fkey(first_name, last_name), decider:users!mission_independence_decisions_decided_by_fkey(first_name, last_name), replacement:users!mission_independence_decisions_replacement_id_fkey(first_name, last_name)')
          .eq('mission_id', missionId).order('decided_at', { ascending: false }).abortSignal(ac.signal),
      ])
      if (ac.signal.aborted) return
      const failure = answers.error ?? decisions.error
      setError(failure !== null)
      if (failure) { console.error('useIndependence:', failure.message); return }
      // Cast : relations imbriquées, dont la forme est fixée par le select ci-dessus.
      setData({ answers: answers.data ?? [], decisions: (decisions.data ?? []) as unknown as RecordedDecision[] })
    })()
    return () => ac.abort()
  }, [missionId, refreshOn, refreshKey])

  return { answers: data?.answers ?? [], decisions: data?.decisions ?? [], loading: !data && !error, loaded: data !== null, error, refetch }
}
