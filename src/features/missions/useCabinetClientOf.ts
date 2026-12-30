import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { fetchEngagementContext, EMPTY_ENGAGEMENT_CONTEXT } from '../clients/engagementContext'
import { fetchClientIdentity } from '../clients/clientNodeIdentity'
import type { CabinetClient } from '../../types/database.types'

/** Fiche du client de la mission, avec son identité et son contexte. */
export function useCabinetClientOf(cabinetId: string | undefined, clientId: string | undefined): CabinetClient | null {
  const [client, setClient] = useState<CabinetClient | null>(null)

  useEffect(() => {
    if (!clientId || !cabinetId) return
    const ac = new AbortController()
    void (async (): Promise<void> => {
      const { data, error } = await supabase.from('cabinet_clients').select('*')
        .eq('cabinet_id', cabinetId).eq('client_org_id', clientId).limit(1).abortSignal(ac.signal)
      if (ac.signal.aborted) return
      if (error) { console.error('useCabinetClientOf:', error.message); return }
      if (!data || data.length === 0) return
      // Identité (P1c.2, nœud) + contexte (P1b, engagement_profiles).
      const [ident, ctx] = await Promise.all([
        fetchClientIdentity(clientId, ac.signal),
        fetchEngagementContext(cabinetId, clientId, ac.signal),
      ])
      if (ac.signal.aborted) return
      // Cast : la fiche est recomposée depuis trois lectures typées séparément.
      setClient({ ...EMPTY_ENGAGEMENT_CONTEXT, ...data[0], ...(ident ?? {}), ...(ctx ?? {}) } as unknown as CabinetClient)
    })()
    return () => ac.abort()
  }, [cabinetId, clientId])

  return client
}
