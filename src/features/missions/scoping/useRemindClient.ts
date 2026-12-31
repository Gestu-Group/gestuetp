import { useCallback } from 'react'
import { useToast } from '../../../hooks/useToast'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'
import { plural } from '../../../lib/plural'

/** Relance de l'organisation auditée : questions et documents encore attendus. */
export function useRemindClient(missionId: string, questPending: number, pendingDocs: number): () => Promise<void> {
  const toast = useToast()
  return useCallback(async () => {
    const res = await invokeEdgeFunction<{ count: number }>('remind-client', { mission_id: missionId, questPending, pendingDocs })
    const count = res.data?.count ?? 0
    if (!res.ok) toast.error(res.status && res.error ? res.error : 'La relance n’est pas partie. Réessayez dans un instant.')
    else if (count === 0) toast.info('Personne à relancer', { description: 'Aucune personne de cette organisation n’a encore accès à la mission.' })
    else toast.success(`Relance envoyée à ${plural(count, 'personne', 'personnes')}`)
  }, [missionId, questPending, pendingDocs, toast])
}
