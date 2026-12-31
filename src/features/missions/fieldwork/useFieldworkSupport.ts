import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { MissionRisk } from '../../../types/database.types'
import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'
import { priorityControls, type PriorityControl } from '../planning/programme/planningModel'
import { controlIndex } from '../scoping/controls/controlIndex'
import type { ScopingRisk } from '../scoping/useScopingData'

interface FieldworkSupport {
  /** Contrôles à examiner en premier, par identifiant. */
  risks: Map<string, PriorityControl>
  /** Contrôles mis de côté en attendant un document du client. */
  waiting: Set<string>
  loading: boolean
  failed: boolean
  refetch: () => void
}

/** Ce qui oriente les travaux : risques du cadrage et documents attendus. */
export function useFieldworkSupport(missionId: string, domains: DomainWithControls[]): FieldworkSupport {
  const [links, setLinks] = useState<ScopingRisk[]>([])
  const [waiting, setWaiting] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])

  useEffect(() => {
    const ac = new AbortController()
    void (async (): Promise<void> => {
      const [risks, waits] = await Promise.all([
        supabase.from('mission_risks').select('*, links:mission_risk_controls(control_id)').eq('mission_id', missionId).abortSignal(ac.signal),
        supabase.from('assessment_waits').select('assessment:control_assessments!inner(mission_id, control_id)').eq('assessment.mission_id', missionId).abortSignal(ac.signal),
      ])
      if (ac.signal.aborted) return
      const error = risks.error ?? waits.error
      if (error) console.error('useFieldworkSupport:', error.message)
      setFailed(error !== null)
      setLoading(false)
      if (error) return
      // Casts : relations imbriquées, dont la forme est fixée par les select ci-dessus.
      const rows = (risks.data ?? []) as unknown as (MissionRisk & { links: { control_id: string }[] })[]
      setLinks(rows.map(({ links: l, ...r }) => ({ ...r, control_ids: l.map((x) => x.control_id) })))
      setWaiting(new Set(((waits.data ?? []) as unknown as { assessment: { control_id: string } }[]).map((w) => w.assessment.control_id)))
    })()
    return () => ac.abort()
  }, [missionId, refreshKey])

  const risks = useMemo(() => new Map(priorityControls(links, controlIndex(domains)).map((c) => [c.id, c])), [links, domains])
  return { risks, waiting, loading, failed, refetch }
}
