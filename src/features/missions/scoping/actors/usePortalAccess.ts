import { useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'

/** `invited` : le compte n'est pas encore activé. */
export type PortalAccess = 'invited' | 'active'

interface AccessRow { permission: string; client_portal_contacts: { email: string; portal_status: string } }

/** Accès au portail pour cette mission, par adresse (rapprochement par adresse, RFC 0007). */
export function usePortalAccess(missionId: string, enabled: boolean, refreshToken: unknown): Map<string, PortalAccess> {
  const [access, setAccess] = useState<Map<string, PortalAccess>>(new Map())
  useEffect(() => {
    if (!enabled) return
    const ac = new AbortController()
    void supabase.from('client_mission_access').select('permission, client_portal_contacts!inner(email, portal_status)').eq('mission_id', missionId).abortSignal(ac.signal).then(({ data, error }) => {
      if (ac.signal.aborted) return
      if (error) { console.error('usePortalAccess:', error.message); return }
      // Cast : la jointure « !inner » n'est pas décrite dans les types tenus à la main.
      const rows = (data ?? []) as unknown as AccessRow[]
      setAccess(new Map(rows.map(({ client_portal_contacts: c }) => [c.email.toLowerCase(), c.portal_status === 'active' ? 'active' : 'invited'])))
    })
    return () => ac.abort()
  }, [missionId, enabled, refreshToken])
  return access
}
