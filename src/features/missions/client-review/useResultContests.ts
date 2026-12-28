import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { AssessmentStatus, ResultContest } from '../../../types/database.types'

export type ContestSummary = Pick<ResultContest, 'id' | 'assessment_id' | 'reason' | 'contested_at' | 'shown_level' | 'response' | 'response_at'>

interface ControlRef {
  id: string
  control_id: string
  status: AssessmentStatus
  auditor_id: string | null
  control: { code: string; name: string } | null
  auditor: { first_name: string; last_name: string } | null
}

export interface MissionContest extends ContestSummary {
  control: ControlRef
  /** Dernière contestation de ce résultat ; les précédentes ont déjà reçu leur réponse. */
  latest: boolean
}

export interface MissionReserve {
  id: string
  comment: string | null
  created_at: string
  control: ControlRef
}

export interface ResultContestsApi {
  contests: MissionContest[]
  reserves: MissionReserve[]
  loading: boolean
  error: boolean
  refetch: () => void
}

const CONTEST_COLUMNS = 'id, assessment_id, reason, contested_at, shown_level, response, response_at'
const CONTROL_COLUMNS = 'id, control_id, status, auditor_id, control:controls(code, name), auditor:users!control_assessments_auditor_id_fkey(first_name, last_name)'

/** Contestations et réserves du client sur une mission, de la plus récente à la plus ancienne. */
export function useResultContests(missionId: string): ResultContestsApi {
  const [data, setData] = useState<{ contests: MissionContest[]; reserves: MissionReserve[] }>({ contests: [], reserves: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])

  useEffect(() => {
    const ac = new AbortController()
    const load = async (): Promise<void> => {
      const [contests, reserves] = await Promise.all([
        supabase.from('result_contests')
          .select(`${CONTEST_COLUMNS}, control:control_assessments!inner(${CONTROL_COLUMNS})`)
          .eq('mission_id', missionId).order('contested_at', { ascending: false })
          .abortSignal(ac.signal).returns<Omit<MissionContest, 'latest'>[]>(),
        supabase.from('assessment_validations')
          .select(`id, comment, created_at, control:control_assessments!inner(${CONTROL_COLUMNS})`)
          .eq('control.mission_id', missionId).eq('stage', 'client_review').eq('with_reserve', true)
          .order('created_at', { ascending: false }).abortSignal(ac.signal).returns<MissionReserve[]>(),
      ])
      if (ac.signal.aborted) return
      const failure = contests.error ?? reserves.error
      if (failure) console.error('[useResultContests]', failure.message)
      const seen = new Set<string>()
      setData({
        contests: (contests.data ?? []).map((c) => {
          const latest = !seen.has(c.assessment_id)
          seen.add(c.assessment_id)
          return { ...c, latest }
        }),
        reserves: reserves.data ?? [],
      })
      setError(failure !== null)
      setLoading(false)
    }
    void load()
    return () => ac.abort()
  }, [missionId, refreshKey])

  return { contests: data.contests, reserves: data.reserves, loading, error, refetch }
}

/** Dernière contestation d'un contrôle, pour la personne qui le corrige ou le relit. */
export function useLatestContest(assessmentId: string): { contest: ContestSummary | null; error: boolean } {
  const [state, setState] = useState<{ contest: ContestSummary | null; error: boolean }>({ contest: null, error: false })

  useEffect(() => {
    const ac = new AbortController()
    void (async (): Promise<void> => {
      const { data, error } = await supabase.from('result_contests').select(CONTEST_COLUMNS)
        .eq('assessment_id', assessmentId).order('contested_at', { ascending: false }).limit(1)
        .abortSignal(ac.signal).returns<ContestSummary[]>()
      if (ac.signal.aborted) return
      if (error) console.error('[useLatestContest]', error.message)
      setState({ contest: data?.[0] ?? null, error: error !== null })
    })()
    return () => ac.abort()
  }, [assessmentId])

  return state
}
