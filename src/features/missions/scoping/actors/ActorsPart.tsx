import { useState } from 'react'
import { Plus } from 'lucide-react'
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { useToast } from '../../../../hooks/useToast'
import type { ClientContact, PortalUser } from '../../../../types/database.types'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { OrgChartImportModal } from '../OrgChartImportModal'
import type { useMissionActors } from '../useMissionActors'
import { ActorDialog, type ActorValues } from './ActorDialog'
import { ActorRow } from './ActorRow'
import { AccountActionDialog, type PendingAction } from '../../../accounts/AccountActionDialog'
import { useAccountActions } from '../../../accounts/useAccountActions'
import { CHECK } from '../formStyles'
import { usePortalAccess } from './usePortalAccess'

export interface InvitePrefill { name: string; email: string; jobTitle?: string }

interface ActorsPartProps {
  missionId: string
  showPortal: boolean
  /** Même lecture que le compteur de la liste des parties. */
  api: ReturnType<typeof useMissionActors>
  /** Sans personne : gérer les accès existants. */
  onInvite: (person?: InvitePrefill) => void
  /** Change après une invitation, pour relire les accès. */
  invitedToken: number
}

/** Partie « Interlocuteurs » : les personnes à rencontrer du côté de l'organisation auditée. */
export function ActorsPart({ missionId, showPortal, api, onInvite, invitedToken }: ActorsPartProps): JSX.Element {
  const toast = useToast()
  const { actors, error, saving, add, update, remove } = api
  const [editing, setEditing] = useState<ClientContact | 'new' | null>(null)
  const [removing, setRemoving] = useState<ClientContact | null>(null)
  const [importing, setImporting] = useState(false)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [alsoRevoke, setAlsoRevoke] = useState(true)
  const { access, failed, refetch } = usePortalAccess(missionId, showPortal, invitedToken)
  const { busy, run } = useAccountActions(refetch)
  const accessOf = (a: ClientContact | null): PortalUser | undefined => access.get((a?.email ?? '').toLowerCase())
  const current = editing === 'new' ? null : editing

  const save = async (values: ActorValues): Promise<boolean> => (current ? update(current.id, values) : (await add(values)) !== null)
  const confirmRemove = async (): Promise<void> => {
    const portal = accessOf(removing)
    // L'accès d'abord : si son retrait échoue, la personne reste dans la liste.
    if (portal && alsoRevoke && !(await run({ action: 'revoke_access', name: portal.contact_name, contact_id: portal.contact_id, mission_id: missionId }))) return
    if (removing && await remove(removing.id)) { toast.success('Personne retirée'); setEditing(null) }
    else toast.error('Cette personne n’est pas retirée. Réessayez dans un instant.')
    setRemoving(null)
  }

  const revoke = (a: ClientContact): void => {
    const portal = accessOf(a)
    if (portal) setPending({ action: 'revoke_access', kind: 'portal', name: portal.contact_name, soleApprover: portal.sole_approver, contact_id: portal.contact_id, mission_id: missionId })
  }

  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>Interlocuteurs{showPortal ? ' de l’organisation auditée' : ''}</h2>
      <p className="mt-1 text-[13px] text-gray-700">Vous les choisirez pour les entretiens.{showPortal ? ' Un accès au portail leur permet de répondre et d’envoyer des documents.' : ''}</p>
      {error && <div className="mt-3"><ErrorAlert message={error} /></div>}
      {failed && <div className="mt-3"><ErrorAlert message="Les accès au portail ne se chargent pas. Rechargez la page avant de retirer une personne." /></div>}
      {actors.length === 0 ? <p className="mt-4 text-[13px] text-gray-700">Personne pour le moment.</p> : (
        <ul className="mt-2 divide-y divide-gray-200">
          {actors.map((a) => (
            <ActorRow key={a.id} actor={a} missionId={missionId} showPortal={showPortal} access={accessOf(a)?.state}
              onInvite={() => onInvite({ name: a.name, email: a.email ?? '', jobTitle: a.job_title ?? undefined })} onManage={() => onInvite()} onRevoke={() => revoke(a)} onEdit={() => setEditing(a)} />
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={`${PRIMARY_BUTTON} min-h-11 gap-2`} onClick={() => setEditing('new')}><Plus size={16} aria-hidden="true" /> Ajouter une personne</button>
        <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={() => setImporting(true)}>Importer un organigramme</button>
        {showPortal && <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={() => onInvite()}>Gérer les accès au portail</button>}
      </div>
      {editing && !removing && <ActorDialog actor={current} saving={saving} takenEmails={actors.filter((a) => a.id !== current?.id && a.email).map((a) => String(a.email).toLowerCase())} onSave={save} onDelete={current ? () => { setAlsoRevoke(true); setRemoving(current) } : undefined} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={removing !== null} title={`Retirer ${removing?.name ?? 'cette personne'} ?`} busy={busy || saving} message={accessOf(removing)
        ? <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-gray-900"><input type="checkbox" className={CHECK} checked={alsoRevoke} onChange={(e) => setAlsoRevoke(e.target.checked)} />Retirer aussi son accès à cette mission sur le portail</label>
        : 'Elle ne figurera plus dans la liste de cette mission.'} confirmLabel="Retirer" variant="danger" onConfirm={() => void confirmRemove()} onClose={() => setRemoving(null)} />
      <AccountActionDialog pending={pending} onClose={() => setPending(null)} onDone={refetch} />
      {importing && (
        <OrgChartImportModal missionId={missionId} onClose={() => setImporting(false)}
          onAdd={async (people) => { for (const p of people) await add(p); setImporting(false) }} />
      )}
    </section>
  )
}
