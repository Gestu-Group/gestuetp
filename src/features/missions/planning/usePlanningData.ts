import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { ClientContact, InterviewSchedule, MissionCalendarEntry, MissionRisk } from '../../../types/database.types'
import type { ScopingRisk } from '../scoping/useScopingData'

export interface PlannedInterview extends InterviewSchedule {
  actor_ids: string[]
  control_ids: string[]
}

export interface PlanningData {
  contacts: ClientContact[]
  interviews: PlannedInterview[]
  calendar: MissionCalendarEntry[]
  risks: ScopingRisk[]
}

const EMPTY: PlanningData = { contacts: [], interviews: [], calendar: [], risks: [] }

async function readPlanning(missionId: string, signal: AbortSignal): Promise<PlanningData> {
  const [contacts, interviews, calendar, risks] = await Promise.all([
    supabase.from('client_contacts').select('*').eq('mission_id', missionId).order('is_primary', { ascending: false }).order('name').abortSignal(signal),
    supabase.from('interview_schedules').select('*, actors:interview_actors(actor_id), covered:interview_controls(control_id)').eq('mission_id', missionId)
      .order('scheduled_date').order('scheduled_time').abortSignal(signal),
    supabase.from('mission_calendar').select('*').eq('mission_id', missionId).abortSignal(signal),
    supabase.from('mission_risks').select('*, links:mission_risk_controls(control_id)').eq('mission_id', missionId).order('created_at').abortSignal(signal),
  ])
  const failure = contacts.error ?? interviews.error ?? calendar.error ?? risks.error
  if (failure) throw new Error(failure.message)
  // Casts : relations imbriquées, dont la forme est fixée par les select ci-dessus.
  const planned = (interviews.data ?? []) as unknown as (InterviewSchedule & { actors: { actor_id: string }[]; covered: { control_id: string }[] })[]
  const linked = (risks.data ?? []) as unknown as (MissionRisk & { links: { control_id: string }[] })[]
  return {
    contacts: contacts.data ?? [],
    interviews: planned.map(({ actors, covered, ...i }) => ({ ...i, actor_ids: actors.map((a) => a.actor_id), control_ids: covered.map((c) => c.control_id) })),
    calendar: calendar.data ?? [],
    risks: linked.map(({ links, ...r }) => ({ ...r, control_ids: links.map((l) => l.control_id) })),
  }
}

export interface UsePlanningDataResult extends PlanningData {
  /** Première lecture seulement : une actualisation garde l'écran en place. */
  loading: boolean
  loaded: boolean
  error: boolean
  refetch: () => void
}

export function usePlanningData(missionId: string): UsePlanningDataResult {
  const [data, setData] = useState<PlanningData>(EMPTY)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])

  useEffect(() => {
    const ac = new AbortController()
    readPlanning(missionId, ac.signal).then((next) => {
      if (ac.signal.aborted) return
      setData(next)
      setLoaded(true)
      setError(false)
    }).catch((err: unknown) => {
      if (ac.signal.aborted) return
      console.error('usePlanningData:', err instanceof Error ? err.message : err)
      setError(true)
    })
    return () => ac.abort()
  }, [missionId, refreshKey])

  return { ...data, loading: !loaded && !error, loaded, error, refetch }
}
