import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'

export interface DeliveredReport { file_path: string; file_size: number | null; delivered_at: string }

/** Rapport remis : la base ne montre au client que celui qui lui a été remis. */
export function useDeliveredReport(missionId: string): { report: DeliveredReport | null; loading: boolean; failed: boolean; refetch: () => void } {
  const [report, setReport] = useState<DeliveredReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])

  useEffect(() => {
    const ac = new AbortController()
    setLoading(true)
    void (async (): Promise<void> => {
      const { data, error } = await supabase.from('reports').select('file_path, file_size, delivered_at').eq('mission_id', missionId)
        .not('file_path', 'is', null).not('delivered_at', 'is', null).order('delivered_at', { ascending: false }).limit(1)
        .abortSignal(ac.signal).returns<DeliveredReport[]>()
      if (ac.signal.aborted) return
      if (error) console.error('useDeliveredReport:', error.message)
      setFailed(error !== null)
      setReport(data?.[0] ?? null)
      setLoading(false)
    })()
    return () => ac.abort()
  }, [missionId, refreshKey])

  return { report, loading, failed, refetch }
}
