import { useEffect, useRef, useState, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../hooks/useToast'
import type { Mission, Framework, Organization, User } from '../../types/database.types'
import type { DomainWithControls } from '../frameworks/useFrameworkDetail'
import type { Control } from '../../types/database.types'

export interface MissionDetail extends Mission {
  framework: Framework
  client: Organization
  cabinet: Organization
  lead_auditor_user: Pick<User, 'id' | 'first_name' | 'last_name'> | null
  associate_user: Pick<User, 'id' | 'first_name' | 'last_name' | 'is_active'> | null
}

export interface MissionMemberRow {
  id: string
  user_id: string
  role: string
  user: Pick<User, 'id' | 'first_name' | 'last_name' | 'email' | 'job_title' | 'is_active'>
}

/** Peut recevoir un contrôle ou mener un entretien : rôle d'auditeur et compte ouvert. */
export const canBeAssigned = (m: MissionMemberRow): boolean => (m.role === 'auditor' || m.role === 'lead_auditor') && m.user.is_active !== false

export interface ControlAssignmentRow {
  id: string
  control_id: string
  auditor_id: string
  control: Control
  auditor: Pick<User, 'id' | 'first_name' | 'last_name'>
}

interface UseMissionDetailResult {
  mission: MissionDetail | null
  members: MissionMemberRow[]
  assignments: ControlAssignmentRow[]
  domains: DomainWithControls[]
  loading: boolean
  error: string | null
  refetch: () => void
}

// Références stables tant que rien n'est chargé.
const NO_MEMBERS: MissionMemberRow[] = []
const NO_ASSIGNMENTS: ControlAssignmentRow[] = []
const NO_DOMAINS: DomainWithControls[] = []
const LOAD_ERROR = 'Impossible de charger la mission. Réessayez dans un instant.'

interface MissionBundle {
  mission: MissionDetail
  members: MissionMemberRow[]
  assignments: ControlAssignmentRow[]
  domains: DomainWithControls[]
}

async function fetchMission(missionId: string, signal: AbortSignal): Promise<MissionDetail | null> {
  const { data, error } = await supabase
    .from('missions')
    .select(`
      *,
      framework:frameworks(*),
      client:organizations!missions_client_id_fkey(*),
      cabinet:organizations!missions_cabinet_id_fkey(*),
      lead_auditor_user:users!missions_lead_auditor_id_fkey(id, first_name, last_name),
      associate_user:users!missions_associate_id_fkey(id, first_name, last_name, is_active)
    `)
    .eq('id', missionId)
    .abortSignal(signal)
    .maybeSingle()
  if (error) throw new Error(`mission: ${error.message}`)
  // Cast : relations imbriquées non décrites dans les types de la base.
  return data as unknown as MissionDetail | null
}

async function fetchMembers(missionId: string, signal: AbortSignal): Promise<MissionMemberRow[]> {
  const { data, error } = await supabase
    .from('mission_members')
    .select('id, user_id, role, user:users!mission_members_user_id_fkey(id, first_name, last_name, email, job_title, is_active)')
    .eq('mission_id', missionId)
    .abortSignal(signal)
  if (error) throw new Error(`membres: ${error.message}`)
  return (data ?? []) as unknown as MissionMemberRow[]
}

async function fetchAssignments(missionId: string, signal: AbortSignal): Promise<ControlAssignmentRow[]> {
  const { data, error } = await supabase
    .from('mission_control_assignments')
    .select('id, control_id, auditor_id, control:controls(*), auditor:users!mission_control_assignments_auditor_id_fkey(id, first_name, last_name)')
    .eq('mission_id', missionId)
    .abortSignal(signal)
  if (error) throw new Error(`affectations: ${error.message}`)
  return (data ?? []) as unknown as ControlAssignmentRow[]
}

async function fetchDomains(frameworkId: string | undefined, signal: AbortSignal): Promise<DomainWithControls[]> {
  if (!frameworkId) return []
  const { data, error } = await supabase
    .from('domains')
    .select('*, controls(*)')
    .eq('framework_id', frameworkId)
    .order('sort_order')
    .abortSignal(signal)
  if (error) throw new Error(`domaines: ${error.message}`)
  const rows = (data ?? []) as unknown as DomainWithControls[]
  return rows.map((d) => ({ ...d, controls: [...(d.controls ?? [])].sort((a, b) => a.sort_order - b.sort_order) }))
}

/** Tout ce dont la page a besoin, chargé en même temps (les domaines attendent le référentiel). */
async function fetchBundle(missionId: string, signal: AbortSignal): Promise<MissionBundle | null> {
  const missionPromise = fetchMission(missionId, signal)
  const [mission, members, assignments, domains] = await Promise.all([
    missionPromise,
    fetchMembers(missionId, signal),
    fetchAssignments(missionId, signal),
    missionPromise.then((m) => fetchDomains(m?.framework?.id, signal)),
  ])
  return mission && { mission, members, assignments, domains }
}

export function useMissionDetail(missionId: string | undefined): UseMissionDetailResult {
  const toast = useToast()
  const [bundle, setBundle] = useState<MissionBundle | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const loadedId = useRef<string | null>(null)

  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])

  useEffect(() => {
    if (!missionId) {
      setLoading(false)
      return
    }

    const ac = new AbortController()
    // Actualisation de la mission affichée : la page reste en place, avec ses filtres et sa sélection.
    const isRefresh = loadedId.current === missionId
    if (!isRefresh) setLoading(true)
    setError(null)

    fetchBundle(missionId, ac.signal)
      .then((next) => {
        if (ac.signal.aborted) return
        loadedId.current = next ? missionId : null
        setBundle(next)
        if (!next) setError('Mission introuvable.')
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (ac.signal.aborted) return
        console.error('useMissionDetail:', err instanceof Error ? err.message : String(err))
        if (isRefresh) toast.error('Actualisation impossible : les informations affichées peuvent être anciennes.')
        else setError(LOAD_ERROR)
        setLoading(false)
      })
    return () => ac.abort()
  }, [missionId, refreshKey, toast])

  return {
    mission: bundle?.mission ?? null,
    members: bundle?.members ?? NO_MEMBERS,
    assignments: bundle?.assignments ?? NO_ASSIGNMENTS,
    domains: bundle?.domains ?? NO_DOMAINS,
    loading, error, refetch,
  }
}
