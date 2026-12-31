import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import type { ClientContact } from '../../../../types/database.types'
import { ResendPortalInvite } from '../../../client-portal/ResendPortalInvite'
import { ROW_BUTTON, TAG } from '../formStyles'
import type { PortalAccess } from './usePortalAccess'

interface ActorRowProps {
  actor: ClientContact
  missionId: string
  showPortal: boolean
  access: PortalAccess | undefined
  onInvite: () => void
  onManage: () => void
  onEdit: () => void
}

const ACCESS: Record<PortalAccess | 'none', { label: string; tone: string }> = {
  none: { label: 'Sans accès', tone: 'bg-gray-100 text-gray-800' },
  invited: { label: 'Invitation en attente', tone: 'bg-gold-200 text-gray-900' },
  active: { label: 'Accès au portail', tone: 'bg-green-100 text-green-900' },
}
const BUTTON = `${SECONDARY_BUTTON} ${ROW_BUTTON}`

export function ActorRow({ actor: a, missionId, showPortal, access, onInvite, onManage, onEdit }: ActorRowProps): JSX.Element {
  const role = [a.job_title, a.department, a.is_primary && 'interlocuteur principal'].filter(Boolean).join(', ')
  const status = ACCESS[access ?? 'none']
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
        <button type="button" className={BUTTON} aria-label={`Modifier ${a.name}`} onClick={onEdit}>Modifier</button>
      </div>
    </li>
  )
}
