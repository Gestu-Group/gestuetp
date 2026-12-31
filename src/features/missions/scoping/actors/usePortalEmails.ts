import { useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'

/** Adresses qui ont déjà un accès au portail de l'organisation auditée (rapprochement par adresse, RFC 0007). */
export function usePortalEmails(clientOrgId: string, enabled: boolean, refreshToken: unknown): Set<string> {
  const [emails, setEmails] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!enabled) return
    const ac = new AbortController()
    void supabase.from('client_portal_contacts').select('email').eq('client_org_id', clientOrgId).abortSignal(ac.signal).then(({ data, error }) => {
      if (ac.signal.aborted) return
      if (error) { console.error('usePortalEmails:', error.message); return }
      setEmails(new Set((data ?? []).map((r: { email: string }) => r.email.toLowerCase())))
    })
    return () => ac.abort()
  }, [clientOrgId, enabled, refreshToken])
  return emails
}
