import { needsClient } from '../plan/clientPlan'
import { combinedStatus, isAwaited } from '../../../missions/evidenceStatus'
import { fetchClientInterviews, upcomingInterviews } from '../interviews'
import type { EvidenceRequestStatus } from '../../../../types/database.types'
import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../../../lib/supabase'
import type { ClientMissionDetail } from '../useClientMissionDetail'

export interface ClientDashboardData {
  /** Mission progress */
  currentPhaseIndex: number
  totalPhases: number
  overallPercent: number
  daysRemaining: number | null
  /** Documents */
  docsExpected: number
  docsUploaded: number
  docsPending: number
  /** Observations posées par le client, en attente de réponse de l'auditeur (info, pas action) */
  observationsAwaitingResponse: number
  /** Interviews */
  upcomingInterviewCount: number
  /** CARs */
  carsPendingCount: number
  /** Computed total pending actions */
  totalPendingActions: number
  loading: boolean
}

const PHASE_ORDER = ['initialization', 'scoping', 'planning', 'fieldwork', 'internal_review', 'client_review', 'closure']

export function useClientDashboardData(mission: ClientMissionDetail): ClientDashboardData {
  const [data, setData] = useState<Omit<ClientDashboardData, 'loading'>>({
    currentPhaseIndex: 0, totalPhases: 6, overallPercent: 0,
    daysRemaining: null,
    docsExpected: 0, docsUploaded: 0, docsPending: 0,
    observationsAwaitingResponse: 0,
    upcomingInterviewCount: 0, carsPendingCount: 0,
    totalPendingActions: 0,
  })
  const [loading, setLoading] = useState(true)

  const fetchAll = useCallback(async (signal?: AbortSignal): Promise<void> => {
    setLoading(true)
    try {
    const session = await supabase.auth.getSession()
    const token = session.data.session?.access_token
    if (signal?.aborted) return
    if (!token) { setLoading(false); return }

    const baseUrl = import.meta.env.VITE_SUPABASE_URL
    const apikey = import.meta.env.VITE_SUPABASE_ANON_KEY
    const headers = { 'apikey': apikey, 'Authorization': `Bearer ${token}` }

    // Phase progress
    const statusIdx = PHASE_ORDER.indexOf(mission.status)
    const currentPhaseIndex = statusIdx >= 0 ? statusIdx : 0
    const overallPercent = Math.round(((currentPhaseIndex) / 6) * 100)

    // Days remaining
    let daysRemaining: number | null = null
    if (mission.end_date) {
      const diff = new Date(mission.end_date).getTime() - Date.now()
      daysRemaining = Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)))
    }

    // Parallel fetches
    const [docsResult, findingsResult, interviewsResult, carsResult] = await Promise.all([
      fetchDocsCounts(mission.id, headers, baseUrl, signal),
      fetchPendingFindings(mission.id, headers, baseUrl, signal),
      // Une panne ici n'efface pas les autres compteurs.
      fetchClientInterviews(mission.id, signal ?? new AbortController().signal).then((l) => upcomingInterviews(l).length).catch((err: unknown) => {
        if (!signal?.aborted) console.error('useClientDashboardData entretiens:', err instanceof Error ? err.message : err)
        return 0
      }),
      fetchPendingCARs(mission.id, headers, baseUrl, signal),
    ])
    if (signal?.aborted) return

    // Observations are non-blocking info, NOT counted in pending actions
    const totalPendingActions = docsResult.pending + interviewsResult + carsResult

    setData({
      currentPhaseIndex, totalPhases: 6, overallPercent, daysRemaining,
      docsExpected: docsResult.expected, docsUploaded: docsResult.uploaded, docsPending: docsResult.pending,
      observationsAwaitingResponse: findingsResult,
      upcomingInterviewCount: interviewsResult,
      carsPendingCount: carsResult,
      totalPendingActions,
    })
    setLoading(false)
    } catch {
      // Abort lors d'un démontage/navigation : on ignore (pas une vraie erreur)
      if (signal?.aborted) return
      setLoading(false)
    }
  }, [mission.id, mission.status, mission.end_date])

  useEffect(() => {
    const ac = new AbortController()
    void fetchAll(ac.signal)
    return () => ac.abort()
  }, [fetchAll])

  return { ...data, loading }
}

type Headers = Record<string, string>

async function fetchDocsCounts(missionId: string, headers: Headers, baseUrl: string, signal?: AbortSignal): Promise<{ expected: number; uploaded: number; pending: number }> {
  const res = await fetch(
    `${baseUrl}/rest/v1/mission_evidence_requests?mission_id=eq.${missionId}&select=status,evidence_catalog(name)`,
    { headers, signal }
  )
  if (!res.ok) return { expected: 0, uploaded: 0, pending: 0 }
  // Réponse REST non typée : colonnes fixées par le select ci-dessus. Un même document peut couvrir plusieurs demandes.
  const rows = await res.json() as { status: EvidenceRequestStatus; evidence_catalog: { name: string } | null }[]
  const byName = new Map<string, EvidenceRequestStatus[]>()
  for (const r of rows) if (r.evidence_catalog) byName.set(r.evidence_catalog.name, [...(byName.get(r.evidence_catalog.name) ?? []), r.status])
  const states = [...byName.values()].map(combinedStatus)
  return {
    expected: states.length,
    uploaded: states.filter((s) => s === 'uploaded').length,
    pending: states.filter(isAwaited).length,
  }
}

async function fetchPendingFindings(missionId: string, headers: Headers, baseUrl: string, signal?: AbortSignal): Promise<number> {
  // Questions du client auxquelles l'équipe n'a pas encore répondu.
  const res = await fetch(`${baseUrl}/rest/v1/rpc/client_mission_results`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_mission: missionId }), signal,
  })
  if (!res.ok) return 0
  const results = await res.json() as { assessment_id: string }[]
  if (!results.length) return 0

  const ids = results.map((r) => r.assessment_id)
  const obsRes = await fetch(
    `${baseUrl}/rest/v1/assessment_observations?assessment_id=in.(${ids.join(',')})&response_text=is.null&select=id`,
    { headers, signal }
  )
  if (!obsRes.ok) return 0
  const pendingObs = await obsRes.json() as { id: string }[]
  return pendingObs.length
}

async function fetchPendingCARs(missionId: string, headers: Headers, baseUrl: string, signal?: AbortSignal): Promise<number> {
  const res = await fetch(
    `${baseUrl}/rest/v1/corrective_action_requests?mission_id=eq.${missionId}&status=in.(open,in_progress)&select=status,verification_status,deadline,client_target_date`,
    { headers, signal }
  )
  if (!res.ok) return 0
  // Réponse REST non typée : colonnes fixées par le select ci-dessus. Même règle que le compteur de l'onglet.
  const cars = await res.json() as Parameters<typeof needsClient>[0][]
  return cars.filter(needsClient).length
}
