import { useState } from 'react'
import { ErrorAlert } from '../../components/ui/ErrorAlert'
import { SECONDARY_BUTTON } from '../../components/ui/buttonStyles'
import type { PortalUser } from '../../types/database.types'
import { CARD, CARD_TITLE } from '../missions/frame/frameStyles'
import { ROW_BUTTON, TAG } from '../missions/scoping/formStyles'
import { AccountActionDialog, type PendingAction } from './AccountActionDialog'
import { PORTAL_STATE } from './portalState'
import { usePortalUsers } from './usePortalUsers'

const BUTTON = `${SECONDARY_BUTTON} ${ROW_BUTTON}`
const missionsLabel = (n: number): string => (n === 0 ? 'Aucune mission' : n === 1 ? '1 mission' : `${n} missions`)

interface RowProps { user: PortalUser; canManage: boolean; closed: boolean; onAct: (action: PendingAction['action']) => void }

function PortalUserRow({ user: u, canManage, closed, onAct }: RowProps): JSX.Element {
  const state = PORTAL_STATE[u.state]
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <div className="min-w-0 flex-1 basis-60 text-[13px] [overflow-wrap:anywhere]">
        <p className="font-semibold text-gray-900">{u.contact_name} <span className={`${TAG} ml-1 ${state.tone}`}>{state.label}</span></p>
        <p className="text-gray-600">{[u.job_title, u.email].filter(Boolean).join(', ')}</p>
        <p className="text-gray-600">{missionsLabel(u.missions)}</p>
      </div>
      {canManage && (
        <div className="flex flex-wrap gap-2">
          {u.missions > 0 && <button type="button" className={BUTTON} aria-label={`Retirer l’accès de ${u.contact_name}`} onClick={() => onAct('revoke_access')}>Retirer l&rsquo;accès</button>}
          {u.user_id && (u.state === 'suspended'
            ? !closed && <button type="button" className={BUTTON} aria-label={`Réactiver ${u.contact_name}`} onClick={() => onAct('reactivate')}>Réactiver</button>
            : <button type="button" className={BUTTON} aria-label={`Archiver ${u.contact_name}`} onClick={() => onAct('suspend')}>Archiver</button>)}
          <button type="button" className={`${BUTTON} text-red-700`} aria-label={`Supprimer ${u.contact_name}`} onClick={() => onAct('delete')}>Supprimer</button>
        </div>
      )}
    </li>
  )
}

/** Personnes qui ouvrent le portail pour une organisation auditée. `closed` : client archivé, ses comptes se rouvrent avec lui. */
export function PortalUsersSection({ orgId, canManage, closed = false }: { orgId: string; canManage: boolean; closed?: boolean }): JSX.Element {
  const { users, loading, failed, refetch } = usePortalUsers(orgId)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const act = (u: PortalUser, action: PendingAction['action']): void => setPending({
    action, kind: 'portal', name: u.contact_name, soleApprover: u.sole_approver,
    ...(action === 'revoke_access' || !u.user_id ? { contact_id: u.contact_id } : { target_user_id: u.user_id ?? undefined }),
  })
  return (
    <section className={CARD}>
      <h3 className={CARD_TITLE}>Utilisateurs du portail</h3>
      <p className="mt-1 text-[13px] text-gray-700">Archivez ou supprimez une personne qui n&rsquo;intervient plus, ou retirez-lui seulement l&rsquo;accès à vos missions.</p>
      {failed && <div className="mt-3"><ErrorAlert message="Les utilisateurs ne se chargent pas. Rechargez la page." /></div>}
      {loading && <p className="mt-3 text-[13px] text-gray-700">Chargement...</p>}
      {!loading && !failed && users.length === 0 && <p className="mt-3 text-[13px] text-gray-700">Personne pour le moment. Invitez les interlocuteurs depuis le cadrage d&rsquo;une mission.</p>}
      {users.length > 0 && <ul className="mt-2 divide-y divide-gray-200">{users.map((u) => <PortalUserRow key={u.contact_id} user={u} canManage={canManage} closed={closed} onAct={(a) => act(u, a)} />)}</ul>}
      <AccountActionDialog pending={pending} onClose={() => setPending(null)} onDone={refetch} />
    </section>
  )
}
