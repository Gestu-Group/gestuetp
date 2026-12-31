import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { PortalUser } from '../../types/database.types'

interface UsePortalUsersResult { users: PortalUser[]; loading: boolean; failed: boolean; refetch: () => void }

/** Utilisateurs du portail d'une organisation auditée, avec l'état de leur compte. */
export function usePortalUsers(orgId: string): UsePortalUsersResult {
  const [state, setState] = useState<{ users: PortalUser[]; loading: boolean; failed: boolean }>({ users: [], loading: true, failed: false })
  const [key, setKey] = useState(0)
  useEffect(() => {
    const ac = new AbortController()
    void supabase.rpc('portal_users', { p_org: orgId }).abortSignal(ac.signal).then(({ data, error }) => {
      if (ac.signal.aborted) return
      if (error) console.error('usePortalUsers:', error.message)
      setState({ users: data ?? [], loading: false, failed: Boolean(error) })
    })
    return () => ac.abort()
  }, [orgId, key])
  const refetch = useCallback(() => setKey((k) => k + 1), [])
  return { ...state, refetch }
}
