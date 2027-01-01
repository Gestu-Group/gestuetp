import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import type { PortalUser } from '../../../../types/database.types'

/** Accès au portail pour cette mission, par adresse (rapprochement par adresse, RFC 0007). */
export function usePortalAccess(missionId: string, enabled: boolean, refreshToken: unknown): { access: Map<string, PortalUser>; failed: boolean; refetch: () => void } {
  const [access, setAccess] = useState<Map<string, PortalUser>>(new Map())
  const [failed, setFailed] = useState(false)
  const [key, setKey] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const ac = new AbortController()
    void supabase.rpc('portal_users', { p_mission: missionId }).abortSignal(ac.signal).then(({ data, error }) => {
      if (ac.signal.aborted) return
      setFailed(error !== null)
      if (error) { console.error('usePortalAccess:', error.message); return }
      setAccess(new Map((data ?? []).map((u) => [u.email.toLowerCase(), u])))
    })
    return () => ac.abort()
  }, [missionId, enabled, refreshToken, key])
  const refetch = useCallback(() => setKey((k) => k + 1), [])
  return { access, failed, refetch }
}
