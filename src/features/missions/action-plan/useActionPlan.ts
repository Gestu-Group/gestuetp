import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { ActionPlanItem, CorrectiveActionRequest, MissionActionPlan } from '../../../types/database.types'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import type { PlanData, PlanFinding } from './planModel'

export interface ActionPlanApi {
  /** Null : pas encore lu, en échec, ou mission pas encore clôturée. */
  data: PlanData | null
  failed: boolean
  refetch: () => void
}

const ITEMS = `*, links:action_plan_item_findings(finding:assessment_findings!finding_id(id, classification, description, risk, recommendation,
  assessment:control_assessments!assessment_id(control:controls!control_id(code, name))))`

interface FindingRow extends Omit<PlanFinding, 'control_code' | 'control_name'> { assessment: { control: { code: string; name: string } | null } | null }
type ItemRow = ActionPlanItem & { links: { finding: FindingRow | null }[] }
type CarRow = CorrectiveActionRequest & Pick<ActionPlanCAR, 'finding'>

async function load(missionId: string, signal: AbortSignal): Promise<PlanData> {
  const [plan, items, cars] = await Promise.all([
    supabase.from('mission_action_plans').select('*').eq('mission_id', missionId).abortSignal(signal).returns<MissionActionPlan[]>(),
    supabase.from('action_plan_items').select(ITEMS).eq('mission_id', missionId).order('created_at').abortSignal(signal).returns<ItemRow[]>(),
    supabase.from('corrective_action_requests').select('*, finding:assessment_findings!finding_id(classification, risk, recommendation)')
      .eq('mission_id', missionId).order('code').abortSignal(signal).returns<CarRow[]>(),
  ])
  const failure = plan.error ?? items.error ?? cars.error
  if (failure) throw new Error(failure.message)
  return {
    plan: plan.data?.[0] ?? null,
    items: (items.data ?? []).map(({ links, ...item }) => ({
      ...item,
      findings: links.flatMap(({ finding }) => {
        if (!finding) return []
        const { assessment, ...rest } = finding
        return [{ ...rest, control_code: assessment?.control?.code ?? null, control_name: assessment?.control?.name ?? null }]
      }),
    })),
    cars: cars.data ?? [],
  }
}

/** Lecture unique du plan pour les étapes, la prochaine action et l'onglet. Sans objet avant la clôture. */
export function useActionPlan(missionId: string | undefined, closed: boolean, refreshToken: unknown): ActionPlanApi {
  const [state, setState] = useState<{ missionId: string; data: PlanData } | null>(null)
  const [failed, setFailed] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])

  useEffect(() => {
    if (!closed || !missionId) return
    const ac = new AbortController()
    load(missionId, ac.signal)
      .then((data) => { if (!ac.signal.aborted) { setState({ missionId, data }); setFailed(false) } })
      .catch((err: unknown) => {
        if (ac.signal.aborted) return
        console.error('[useActionPlan]', err instanceof Error ? err.message : err)
        setFailed(true)
      })
    return () => ac.abort()
  }, [missionId, closed, refreshKey, refreshToken])

  return { data: closed && state?.missionId === missionId ? state?.data ?? null : null, failed: closed && failed, refetch }
}
