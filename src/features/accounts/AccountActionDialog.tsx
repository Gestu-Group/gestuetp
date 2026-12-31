import type { ReactNode } from 'react'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { useAccountActions, type AccountRequest } from './useAccountActions'

export interface PendingAction extends AccountRequest {
  kind: 'member' | 'portal'
  /** Seule personne à pouvoir répondre au nom du client sur une mission en cours. */
  soleApprover?: boolean
}

interface AccountActionDialogProps {
  pending: PendingAction | null
  onClose: () => void
  onDone: () => void
}

const TITLES: Record<AccountRequest['action'], (name: string) => string> = {
  suspend: (n) => `Archiver ${n} ?`,
  reactivate: (n) => `Réactiver ${n} ?`,
  delete: (n) => `Supprimer ${n} ?`,
  revoke_access: (n) => `Retirer l’accès de ${n} ?`,
}
const LABELS: Record<AccountRequest['action'], string> = {
  suspend: 'Archiver', reactivate: 'Réactiver', delete: 'Supprimer définitivement', revoke_access: 'Retirer l’accès',
}

function explain({ action, kind, mission_id, target_user_id }: PendingAction): ReactNode {
  if (action === 'reactivate') return 'Cette personne pourra de nouveau se connecter, avec les mêmes droits.'
  if (action === 'revoke_access') return mission_id
    ? 'Cette personne ne verra plus cette mission. Ses réponses et ses documents sont conservés, et son compte reste ouvert.'
    : 'Cette personne ne verra plus aucune de vos missions. Ses réponses et ses documents sont conservés. Pour lui redonner accès, il faudra la réinviter.'
  if (action === 'suspend') return kind === 'member'
    ? 'Cette personne ne pourra plus se connecter. Son travail est conservé et vous pourrez la réactiver. Pensez à réaffecter ses contrôles en cours.'
    : 'Cette personne ne pourra plus se connecter. Ses réponses sont conservées et vous pourrez la réactiver.'
  if (!target_user_id) return 'Cette action est définitive. Cette personne n’a pas de compte : ses coordonnées sont effacées des contacts du client. Elle reste dans la liste des interlocuteurs des missions où vous l’avez ajoutée.'
  return 'Cette action est définitive. Son compte et ses coordonnées de connexion sont effacés, et son adresse pourra resservir. Son nom reste sur le travail déjà fait dans les missions.'
}

/** Confirmation commune ; la suppression demande de saisir le nom. */
export function AccountActionDialog({ pending, onClose, onDone }: AccountActionDialogProps): JSX.Element | null {
  const { busy, run } = useAccountActions(onDone)
  if (!pending) return null
  const { action, name, target_user_id, contact_id, mission_id, soleApprover } = pending
  const removes = pending.action !== 'reactivate'
  const confirm = async (): Promise<void> => { await run({ action, name, target_user_id, contact_id, mission_id }); onClose() }
  return (
    <ConfirmDialog open title={TITLES[pending.action](pending.name)} confirmLabel={LABELS[pending.action]} busy={busy}
      variant={pending.action === 'delete' ? 'danger' : 'default'} confirmWord={pending.action === 'delete' ? pending.name : undefined}
      message={<>
        <p>{explain(pending)}</p>
        {removes && soleApprover && <p className="mt-3 rounded-lg bg-gold-50 p-3 font-semibold text-gray-900">C&rsquo;est le seul approbateur d&rsquo;une mission en cours. Désignez-en un autre pour que le client puisse répondre.</p>}
      </>}
      onConfirm={() => void confirm()} onClose={onClose} />
  )
}
