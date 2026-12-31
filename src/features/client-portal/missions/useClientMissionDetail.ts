import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../../lib/supabase'
import { hasClientReviewPhase, PHASE_LABELS } from '../../missions/mission-constants'
import { readMissionContacts, type MissionContact } from '../missionContacts'
import type { ClientMission } from '../useClientMissions'

export interface ClientMissionDetail extends MissionContact, Pick<ClientMission, 'kind' | 'workflow_version' | 'workflow_disabled_steps'> {
  id: string
  name: string
  status: string
  status_label: string
  start_date: string | null
  end_date: string | null
  framework_id: string | null
  framework_name: string | null
  cabinet_id: string
  client_id: string | null
  client_name: string | null
  /** Fin du délai de réponse sur les résultats. */
  observations_due_date: string | null
  audit_conclusion: string | null
  audit_conclusion_comment: string | null
  /** Le client peut envoyer des observations ; sinon il consulte les résultats (contrôle d'un régulateur). */
  asks_decision: boolean
}

interface UseClientMissionDetailReturn {
  mission: ClientMissionDetail | null
  permission: string | null
  loading: boolean
  error: string | null
  refetch: () => void
}

export function useClientMissionDetail(missionId: string | undefined): UseClientMissionDetailReturn {
  const [mission, setMission] = useState<ClientMissionDetail | null>(null)
  const [permission, setPermission] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async (signal?: AbortSignal): Promise<void> => {
    if (!missionId) return
    setLoading(true)
    setError(null)

    try {
    const session = await supabase.auth.getSession()
    const token = session.data.session?.access_token
    if (signal?.aborted) return
    if (!token) {
      setError('Non authentifi\u00e9')
      setLoading(false)
      return
    }

    const baseUrl = import.meta.env.VITE_SUPABASE_URL
    const apikey = import.meta.env.VITE_SUPABASE_ANON_KEY
    const headers = { 'apikey': apikey, 'Authorization': `Bearer ${token}` }

    // Fetch mission (sans join pour éviter erreur 300)
    const missionRes = await fetch(
      `${baseUrl}/rest/v1/missions?id=eq.${missionId}&select=id,name,status,start_date,end_date,cabinet_id,framework_id,client_id,kind,workflow_version,workflow_disabled_steps,observations_due_date,audit_conclusion,audit_conclusion_comment`,
      { headers, signal }
    )
    if (signal?.aborted) return

    if (!missionRes.ok) {
      setError('Mission introuvable ou acc\u00e8s refus\u00e9')
      setLoading(false)
      return
    }

    const missions = await missionRes.json() as Record<string, unknown>[]
    if (!missions.length) {
      setError('Mission introuvable')
      setLoading(false)
      return
    }

    const m = missions[0]

    const contactOf = await readMissionContacts(signal)

    // Fetch framework, client names
    let frameworkName: string | null = null
    let clientName: string | null = null

    if (m.framework_id) {
      const fwRes = await fetch(`${baseUrl}/rest/v1/frameworks?id=eq.${m.framework_id}&select=name`, { headers, signal })
      if (fwRes.ok) {
        const fwData = await fwRes.json() as { name: string }[]
        frameworkName = fwData[0]?.name ?? null
      }
    }
    if (m.client_id) {
      const clRes = await fetch(`${baseUrl}/rest/v1/organizations?id=eq.${m.client_id}&select=name`, { headers, signal })
      if (clRes.ok) {
        const clData = await clRes.json() as { name: string }[]
        clientName = clData[0]?.name ?? null
      }
    }

    if (signal?.aborted) return

    setMission({
      id: m.id as string,
      name: m.name as string,
      status: m.status as string,
      status_label: PHASE_LABELS[m.status as string] ?? (m.status as string),
      start_date: m.start_date as string | null,
      end_date: m.end_date as string | null,
      framework_id: (m.framework_id as string | null) ?? null,
      framework_name: frameworkName,
      ...contactOf(m.id as string),
      cabinet_id: m.cabinet_id as string,
      client_id: (m.client_id as string | null) ?? null,
      client_name: clientName,
      asks_decision: hasClientReviewPhase(m),
      observations_due_date: (m.observations_due_date as string | null) ?? null,
      audit_conclusion: (m.audit_conclusion as string | null) ?? null,
      audit_conclusion_comment: (m.audit_conclusion_comment as string | null) ?? null,
      // Réponse REST non typée : colonnes fixées par le select ci-dessus.
      kind: (m.kind as ClientMission['kind']) ?? null,
      workflow_version: (m.workflow_version as ClientMission['workflow_version']) ?? null,
      workflow_disabled_steps: (m.workflow_disabled_steps as string[] | null) ?? null,
    })

    // Fetch permission
    const accessRes = await fetch(
      `${baseUrl}/rest/v1/client_mission_access?mission_id=eq.${missionId}&select=permission&limit=1`,
      { headers, signal }
    )
    if (signal?.aborted) return
    // Une panne ne doit pas passer pour un rôle de lecteur : le client croirait n'avoir rien à faire.
    if (!accessRes.ok) {
      console.error('[useClientMissionDetail] accès:', accessRes.status)
      setError('Erreur de chargement de la mission')
      setLoading(false)
      return
    }
    const accessData = await accessRes.json() as { permission: string }[]
    setPermission(accessData?.[0]?.permission ?? 'viewer')

    setLoading(false)
    } catch {
      // Abort lors d'un démontage/navigation : on ignore (pas une vraie erreur)
      if (signal?.aborted) return
      setError('Erreur de chargement de la mission')
      setLoading(false)
    }
  }, [missionId])

  useEffect(() => {
    const ac = new AbortController()
    void fetchData(ac.signal)
    return () => ac.abort()
  }, [fetchData])

  return { mission, permission, loading, error, refetch: fetchData }
}
