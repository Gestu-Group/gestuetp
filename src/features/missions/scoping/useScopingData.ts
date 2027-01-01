import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { MissionExclusion, MissionRisk, MissionScope, MissionScopingNote } from '../../../types/database.types'

interface Person { first_name: string; last_name: string }
export type ScopeExclusion = MissionExclusion & { excluder: Person | null }
export type ScopingRisk = MissionRisk & { control_ids: string[] }
export type SharedNote = MissionScopingNote & { sharer: Person | null }

export interface ScopingData {
  exclusions: ScopeExclusion[]
  risks: ScopingRisk[]
  scope: MissionScope | null
  /** De la plus récente à la plus ancienne. */
  notes: SharedNote[]
}

const EMPTY: ScopingData = { exclusions: [], risks: [], scope: null, notes: [] }

async function readScoping(missionId: string, signal: AbortSignal): Promise<ScopingData> {
  const [exclusions, risks, scope, notes] = await Promise.all([
    supabase.from('mission_exclusions').select('*, excluder:users!mission_exclusions_excluded_by_fkey(first_name, last_name)').eq('mission_id', missionId).order('created_at').abortSignal(signal),
    supabase.from('mission_risks').select('*, links:mission_risk_controls(control_id)').eq('mission_id', missionId).order('created_at').abortSignal(signal),
    supabase.from('mission_scope').select('*').eq('mission_id', missionId).abortSignal(signal).maybeSingle(),
    supabase.from('mission_scoping_notes').select('*, sharer:users!mission_scoping_notes_shared_by_fkey(first_name, last_name)').eq('mission_id', missionId).order('version', { ascending: false }).abortSignal(signal),
  ])
  const failure = exclusions.error ?? risks.error ?? scope.error ?? notes.error
  if (failure) throw new Error(failure.message)
  // Casts : relations imbriquées, dont la forme est fixée par les select ci-dessus.
  const withLinks = (risks.data ?? []) as unknown as (MissionRisk & { links: { control_id: string }[] })[]
  return {
    exclusions: (exclusions.data ?? []) as unknown as ScopeExclusion[],
    risks: withLinks.map(({ links, ...r }) => ({ ...r, control_ids: links.map((l) => l.control_id) })),
    scope: scope.data,
    notes: (notes.data ?? []) as unknown as SharedNote[],
  }
}

export interface UseScopingDataResult extends ScopingData {
  /** Première lecture seulement : une actualisation garde l'écran en place. */
  loading: boolean
  /** Des données ont déjà été lues : une panne ensuite ne ferme pas l'écran, ni la saisie en cours. */
  loaded: boolean
  error: string | null
  refetch: () => void
}

export function useScopingData(missionId: string | undefined): UseScopingDataResult {
  const [data, setData] = useState<ScopingData>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])

  useEffect(() => {
    if (!missionId) { setLoading(false); return }
    const ac = new AbortController()
    readScoping(missionId, ac.signal).then((next) => {
      if (ac.signal.aborted) return
      setData(next)
      setLoaded(true)
      setError(null)
      setLoading(false)
    }).catch((err: unknown) => {
      if (ac.signal.aborted) return
      console.error('useScopingData:', err instanceof Error ? err.message : err)
      setError('Le cadrage ne se charge pas. Réessayez dans un instant.')
      setLoading(false)
    })
    return () => ac.abort()
  }, [missionId, refreshKey])

  return { ...data, loading, loaded, error, refetch }
}
