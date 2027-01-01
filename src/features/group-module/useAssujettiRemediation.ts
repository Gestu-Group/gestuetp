import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { fetchAllRows } from '../../lib/fetchAllRows'
import { isActionLate } from '../missions/action-plan/actionState'

export interface FindingRow {
  id: string
  classification: string
  description: string
  priority: string | null
  controlCode: string | null
}

export interface CarRow {
  id: string
  code: string
  classification: string
  controlCode: string | null
  description: string
  status: string
  verificationStatus: string
  isLate: boolean
}

/**
 * Remédiation d'un assujetti (Regul) : constats (assessment_findings via les
 * assessments de ses missions) + plans d'action (CAR de mission + CAR manuelles
 * entity_id). Tout scopé par la RLS existante. Passer entityId=undefined pour ne
 * rien charger (capacité measures absente).
 */
export function useAssujettiRemediation(missionIds: string[], entityId: string | undefined): { findings: FindingRow[]; cars: CarRow[]; loading: boolean } {
  const [findings, setFindings] = useState<FindingRow[]>([])
  const [cars, setCars] = useState<CarRow[]>([])
  const [loading, setLoading] = useState(true)
  const key = missionIds.join(',')

  useEffect(() => {
    if (!entityId) { setFindings([]); setCars([]); setLoading(false); return }
    const ac = new AbortController()
    setLoading(true)
    const ids = key ? key.split(',') : []

    const load = async (): Promise<void> => {
      // --- Constats ---
      let findingRows: FindingRow[] = []
      if (ids.length > 0) {
        const { data: found, error: fErr } = await fetchAllRows((from, to) => supabase
          .from('assessment_findings')
          .select('id, classification, description, priority, control_assessments!inner(mission_id, control:controls(code))', { count: 'exact' })
          .in('control_assessments.mission_id', ids).order('id').range(from, to).abortSignal(ac.signal))
        if (fErr) console.error('[useAssujettiRemediation] findings:', fErr.message)
        // Relations absentes des types : forme fixée par le select ci-dessus.
        const list = found as unknown as Array<Omit<FindingRow, 'controlCode'> & { control_assessments: { control: { code: string } | null } }>
        findingRows = list.map(({ control_assessments: a, ...f }) => ({ ...f, controlCode: a.control?.code ?? null }))
      }
      if (ac.signal.aborted) return

      // --- Plans d'action (CAR de mission + manuelles) ---
      const sel = 'id, code, finding_classification, control_code, description, status, verification_status, deadline, client_target_date'
      type CarRaw = { id: string; code: string; finding_classification: string; control_code: string | null; description: string; status: string; verification_status: string; deadline: string | null; client_target_date: string | null }
      const raw: CarRaw[] = []
      if (ids.length > 0) {
        const { data: mc, error: mcErr } = await supabase.from('corrective_action_requests').select(sel).in('mission_id', ids).neq('status', 'delivered').abortSignal(ac.signal)
        if (mcErr) console.error('[useAssujettiRemediation] CAR mission:', mcErr.message)
        raw.push(...((mc ?? []) as CarRaw[]))
      }
      const { data: xc, error: xcErr } = await supabase.from('corrective_action_requests').select(sel).eq('entity_id', entityId).neq('status', 'delivered').abortSignal(ac.signal)
      if (xcErr) console.error('[useAssujettiRemediation] CAR manuel:', xcErr.message)
      raw.push(...((xc ?? []) as CarRaw[]))
      if (ac.signal.aborted) return

      const seen = new Set<string>()
      const carRows: CarRow[] = []
      for (const c of raw) {
        if (seen.has(c.id)) continue
        seen.add(c.id)
        carRows.push({ id: c.id, code: c.code, classification: c.finding_classification, controlCode: c.control_code, description: c.description, status: c.status, verificationStatus: c.verification_status, isLate: isActionLate(c) })
      }

      setFindings(findingRows)
      setCars(carRows)
      setLoading(false)
    }

    void load()
    return () => ac.abort()
  }, [key, entityId])

  return { findings, cars, loading }
}
