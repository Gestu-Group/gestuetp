import { useCallback, useState } from 'react'
import { useToast } from '../../hooks/useToast'
import { invokeEdgeFunction } from '../../lib/invokeEdgeFunction'

export type AccountAction = 'suspend' | 'reactivate' | 'delete' | 'revoke_access'

export interface AccountRequest {
  action: AccountAction
  name: string
  target_user_id?: string
  contact_id?: string
  mission_id?: string
}

const DONE: Record<AccountAction, string> = {
  suspend: 'Compte archivé',
  reactivate: 'Compte réactivé',
  delete: 'Compte supprimé',
  revoke_access: 'Accès retiré',
}

/** Archiver, réactiver, supprimer un compte ou retirer un accès : le serveur contrôle les droits. */
export function useAccountActions(onDone: () => void): { busy: boolean; run: (request: AccountRequest) => Promise<boolean> } {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = useCallback(async ({ name, ...body }: AccountRequest): Promise<boolean> => {
    setBusy(true)
    const res = await invokeEdgeFunction('manage-member', body)
    setBusy(false)
    if (!res.ok) {
      toast.error(res.status && res.error ? res.error : 'Rien n’a été modifié. Réessayez dans un instant.')
      return false
    }
    toast.success(`${body.action === 'delete' && !body.target_user_id ? 'Contact supprimé' : DONE[body.action]} : ${name}`)
    onDone()
    return true
  }, [onDone, toast])
  return { busy, run }
}
