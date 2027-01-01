import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { MissionClosureRequest, MissionReviewAgreement } from '../../../types/database.types'
import type { MissionDetail } from '../useMissionDetail'
import type { MissionFollowUp, MissionObservation } from './observationState'

export interface MissionFollowUpApi {
  /** Null : pas encore lu, en échec, ou sans objet à cette étape. */
  data: MissionFollowUp | null
  failed: boolean
  refetch: () => void
}

const OBSERVATION = `id, assessment_id, kind, reason, contested_by, contested_at, shown_level, shown_findings, decision, instruction, response, response_at, file_path, file_name,
  control:control_assessments!inner(control_id, status, auditor_id, conformity_level, control:controls(code, name), auditor:users!control_assessments_auditor_id_fkey(first_name, last_name))`
const STEPS = ['internal_review', 'client_review', 'closure']

/** Noms des personnes du client : leurs comptes ne sont pas lisibles par l'équipe, leurs fiches de contact le sont. */
export async function readContactNames(clientId: string, signal?: AbortSignal): Promise<Map<string | null, string>> {
  const query = supabase.from('client_portal_contacts').select('user_id, contact_name').eq('client_org_id', clientId)
  const { data, error } = await (signal ? query.abortSignal(signal) : query).returns<{ user_id: string | null; contact_name: string }[]>()
  // Sans le nom, l'observation reste lisible et datée.
  if (error) console.error('readContactNames:', error.message)
  return new Map((data ?? []).map((c) => [c.user_id, c.contact_name]))
}

async function load(mission: Pick<MissionDetail, 'id' | 'client_id'>, signal: AbortSignal): Promise<MissionFollowUp> {
  const [observations, request, report, agreements, names] = await Promise.all([
    supabase.from('result_contests').select(OBSERVATION).eq('mission_id', mission.id).order('contested_at', { ascending: false })
      .abortSignal(signal).returns<(Omit<MissionObservation, 'author'> & { contested_by: string | null })[]>(),
    supabase.from('mission_closure_requests').select('*').eq('mission_id', mission.id).abortSignal(signal).returns<MissionClosureRequest[]>(),
    supabase.from('reports').select('id, file_path, saved_at, delivered_at').eq('mission_id', mission.id).eq('format', 'pdf')
      .order('created_at', { ascending: false }).limit(1).abortSignal(signal).returns<NonNullable<MissionFollowUp['report']>[]>(),
    supabase.from('mission_review_agreements').select('*').eq('mission_id', mission.id).order('created_at', { ascending: false })
      .abortSignal(signal).returns<MissionReviewAgreement[]>(),
    readContactNames(mission.client_id, signal),
  ])
  const failure = observations.error ?? request.error ?? report.error ?? agreements.error
  if (failure) throw new Error(failure.message)
  const agreement = agreements.data?.find((a) => a.cancelled_at === null) ?? null
  return {
    observations: (observations.data ?? []).map(({ contested_by, ...o }) => ({ ...o, author: names.get(contested_by) ?? null })),
    request: request.data?.[0] ?? null,
    agreement,
    cancelled: agreement?.given_at ? null : agreements.data?.find((a) => a.cancelled_at !== null && a.given_at !== null) ?? null,
    report: report.data?.[0] ?? null,
  }
}

/** Lecture unique pour les étapes, la prochaine action, les observations et la clôture. Réservée au chef et à l'associé. */
export function useMissionFollowUp(mission: MissionDetail | null, isPrivileged: boolean, refreshToken: unknown): MissionFollowUpApi {
  const [state, setState] = useState<{ missionId: string; data: MissionFollowUp } | null>(null)
  const [failed, setFailed] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])
  const id = mission?.id
  const clientId = mission?.client_id
  const enabled = isPrivileged && STEPS.includes(mission?.status ?? '')

  useEffect(() => {
    if (!enabled || !id || !clientId) return
    const ac = new AbortController()
    load({ id, client_id: clientId }, ac.signal)
      .then((data) => { if (!ac.signal.aborted) { setState({ missionId: id, data }); setFailed(false) } })
      .catch((err: unknown) => {
        if (ac.signal.aborted) return
        console.error('[useMissionFollowUp]', err instanceof Error ? err.message : err)
        setFailed(true)
      })
    return () => ac.abort()
  }, [enabled, id, clientId, refreshKey, refreshToken])

  return { data: enabled && !failed && state?.missionId === id ? state?.data ?? null : null, failed: enabled && failed, refetch }
}
