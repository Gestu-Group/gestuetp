import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import type { CorrectiveActionRequest, MissionActionPlan } from '../../../../types/database.types'
import type { ActionPlanCAR } from '../../../reports/generateActionPlanXLSX'
import { fetchClientResultRows } from '../results/useClientResults'

export interface PlanContact {
  id: string
  contact_name: string | null
  email: string
}

export interface ClientPlanApi {
  cars: ActionPlanCAR[]
  contacts: PlanContact[]
  /** Envoi du plan ; null pour un plan plus ancien ou pas encore envoyé. */
  plan: MissionActionPlan | null
  loading: boolean
  error: boolean
  refetch: () => void
  /** Range l'action envoyée sans attendre la relecture. */
  markSent: (id: string) => void
}

type LoadedPlan = Pick<ClientPlanApi, 'cars' | 'contacts' | 'plan'>

async function loadPlan(missionId: string, clientId: string | null, signal: AbortSignal): Promise<LoadedPlan> {
  const { data, error } = await supabase.from('corrective_action_requests').select('*')
    .eq('mission_id', missionId).order('code').abortSignal(signal).returns<CorrectiveActionRequest[]>()
  if (error) throw new Error(`actions: ${error.message}`)
  if (data.length === 0) return { cars: [], contacts: [], plan: null }

  // Le constat donne la recommandation ; les contacts servent à nommer un responsable.
  const [results, contacts, plan] = await Promise.all([
    fetchClientResultRows(missionId, signal),
    clientId === null ? null : supabase.from('client_portal_contacts').select('id, contact_name, email')
      .eq('client_org_id', clientId).order('contact_name').abortSignal(signal).returns<PlanContact[]>(),
    supabase.from('mission_action_plans').select('*').eq('mission_id', missionId).abortSignal(signal).maybeSingle<MissionActionPlan>(),
  ])
  // Sans la date d'envoi, les actions restent complètes.
  if (plan.error) console.error('useClientPlan envoi:', plan.error.message)
  if (contacts?.error) throw new Error(`contacts: ${contacts.error.message}`)
  const findings = new Map(results.flatMap((r) => r.findings).map((f) => [f.id, f]))
  return {
    cars: data.map((car) => ({ ...car, finding: car.finding_id ? findings.get(car.finding_id) ?? null : null })),
    contacts: contacts?.data ?? [],
    plan: plan.data,
  }
}

/** Plan d'action vu du portail : une seule lecture pour l'onglet et son compteur. */
export function useClientPlan(missionId: string | undefined, clientId: string | null | undefined): ClientPlanApi {
  const [plan, setPlan] = useState<LoadedPlan>({ cars: [], contacts: [], plan: null })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])

  const markSent = useCallback((id: string) => setPlan((prev) => ({
    ...prev, cars: prev.cars.map((c) => (c.id === id ? { ...c, status: c.status === 'in_progress' ? 'proof_submitted' : 'client_responded' } : c)),
  })), [])

  useEffect(() => {
    if (!missionId) return
    const ac = new AbortController()
    setLoading(true)
    loadPlan(missionId, clientId ?? null, ac.signal)
      .then((next) => { if (!ac.signal.aborted) { setPlan(next); setError(false); setLoading(false) } })
      .catch((err: unknown) => {
        if (ac.signal.aborted) return
        console.error('useClientPlan:', err instanceof Error ? err.message : err)
        setError(true)
        setLoading(false)
      })
    return () => ac.abort()
  }, [missionId, clientId, refreshKey])

  return { ...plan, loading, error, refetch, markSent }
}
