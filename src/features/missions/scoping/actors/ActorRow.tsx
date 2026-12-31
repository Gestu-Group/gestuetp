import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import type { ClientContact, PortalUserState } from '../../../../types/database.types'
import { ResendPortalInvite } from '../../../client-portal/ResendPortalInvite'
import { ROW_BUTTON, TAG } from '../formStyles'
import { PORTAL_STATE } from '../../../accounts/portalState'

interface ActorRowProps {
  actor: ClientContact
  missionId: string
  showPortal: boolean
  access: PortalUserState | undefined
  onInvite: () => void
  onManage: () => void
  onRevoke: () => void
  onEdit: () => void
}

const BUTTON = `${SECONDARY_BUTTON} ${ROW_BUTTON}`

export function ActorRow({ actor: a, missionId, showPortal, access, onInvite, onManage, onRevoke, onEdit }: ActorRowProps): JSX.Element {
  const role = [a.job_title, a.department, a.is_primary && 'interlocuteur principal'].filter(Boolean).join(', ')
  const status = PORTAL_STATE[access ?? 'none']
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <div className="min-w-0 flex-1 basis-60 text-[13px] [overflow-wrap:anywhere]">
        <p className="font-semibold text-gray-900">{a.name} {showPortal && <span className={`${TAG} ml-1 ${status.tone}`}>{status.label}</span>}</p>
        <p className="text-gray-600">{role || 'Fonction non précisée'}</p>
        {(a.email || a.phone) && <p className="text-gray-600">{[a.email, a.phone].filter(Boolean).join(', ')}</p>}
        {access === 'invited' && <p className="mt-1 text-gray-700">Le compte n&rsquo;est pas encore activé. Si rien n&rsquo;arrive, vérifiez l&rsquo;adresse, puis renvoyez l&rsquo;invitation.</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {showPortal && !access && a.email && <button type="button" className={BUTTON} aria-label={`Inviter ${a.name} au portail`} onClick={onInvite}>Inviter</button>}
        {access === 'invited' && a.email && <ResendPortalInvite missionId={missionId} email={a.email} name={a.name} className={BUTTON} />}
        {access && <button type="button" className={BUTTON} aria-label={`Changer le rôle de ${a.name} au portail`} onClick={onManage}>Rôle au portail</button>}
        {access && <button type="button" className={BUTTON} aria-label={`Retirer l’accès de ${a.name}`} onClick={onRevoke}>Retirer l&rsquo;accès</button>}
        <button type="button" className={BUTTON} aria-label={`Modifier ${a.name}`} onClick={onEdit}>Modifier</button>
      </div>
    </li>
  )
}
