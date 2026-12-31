import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import type { Database } from '../../../../types/database.types'
import type { ClientResult } from './clientResults'

/** Ligne de la fonction client_mission_results. */
type ClientResultRow = Database['public']['Functions']['client_mission_results']['Returns'][number]

interface DomainRow {
  id: string
  name: string
  sort_order: number
  controls: { id: string; code: string; name: string; description: string | null; sort_order: number }[]
}

export interface ClientResultsApi {
  /** Dans l'ordre du référentiel. */
  results: ClientResult[]
  loading: boolean
  error: boolean
  refetch: () => void
}

/** Lecture unique des résultats du portail : la base décide de ce que le client peut voir. */
export async function fetchClientResultRows(missionId: string, signal?: AbortSignal): Promise<ClientResultRow[]> {
  const query = supabase.rpc('client_mission_results', { p_mission: missionId })
  const { data, error } = await (signal ? query.abortSignal(signal) : query)
  if (error) throw new Error(`client_mission_results: ${error.message}`)
  return data ?? []
}

async function loadResults(missionId: string, frameworkId: string, signal: AbortSignal): Promise<ClientResult[]> {
  const [rows, domains] = await Promise.all([
    fetchClientResultRows(missionId, signal),
    supabase
      .from('domains')
      .select('id, name, sort_order, controls(id, code, name, description, sort_order)')
      .eq('framework_id', frameworkId)
      .order('sort_order')
      .abortSignal(signal)
      .returns<DomainRow[]>(),
  ])
  if (domains.error) throw new Error(`domains: ${domains.error.message}`)
  const byControl = new Map(rows.map((r) => [r.control_id, r]))
  return (domains.data ?? []).flatMap((domain) =>
    [...domain.controls].sort((a, b) => a.sort_order - b.sort_order).flatMap((control): ClientResult[] => {
      const row = byControl.get(control.id)
      return row ? [{
        id: row.assessment_id, controlId: control.id, code: control.code, name: control.name, requirement: control.description,
        domainId: domain.id, domainName: domain.name, correcting: row.correcting, level: row.conformity_level,
        findings: row.findings, observations: row.observations, naReason: row.na_reason, naDetails: row.na_details,
      }] : []
    }))
}

/** `enabled` : les résultats ne sont transmis qu'à la transmission. */
export function useClientResults(missionId: string | undefined, frameworkId: string | null | undefined, enabled: boolean): ClientResultsApi {
  const [results, setResults] = useState<ClientResult[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])

  useEffect(() => {
    if (!missionId || !frameworkId || !enabled) { setLoading(false); return }
    const ac = new AbortController()
    setLoading(true)
    loadResults(missionId, frameworkId, ac.signal)
      .then((list) => { if (!ac.signal.aborted) { setResults(list); setError(false); setLoading(false) } })
      .catch((err: unknown) => {
        if (ac.signal.aborted) return
        console.error('[useClientResults]', err instanceof Error ? err.message : err)
        setError(true)
        setLoading(false)
      })
    return () => ac.abort()
  }, [missionId, frameworkId, enabled, refreshKey])

  return { results, loading, error, refetch }
}
