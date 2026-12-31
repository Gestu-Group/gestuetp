import { useState } from 'react'
import { Plus } from 'lucide-react'
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { useToast } from '../../../../hooks/useToast'
import type { ClientContact } from '../../../../types/database.types'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { OrgChartImportModal } from '../OrgChartImportModal'
import type { useMissionActors } from '../useMissionActors'
import { ActorDialog, type ActorValues } from './ActorDialog'
import { ActorRow } from './ActorRow'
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
  const access = usePortalAccess(missionId, showPortal, invitedToken)
  const current = editing === 'new' ? null : editing

  const save = async (values: ActorValues): Promise<boolean> => (current ? update(current.id, values) : (await add(values)) !== null)
  const confirmRemove = async (): Promise<void> => {
    if (removing && await remove(removing.id)) { toast.success('Personne retirée'); setEditing(null) }
    else toast.error('Cette personne n’est pas retirée. Réessayez dans un instant.')
    setRemoving(null)
  }

  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>Interlocuteurs{showPortal ? ' de l’organisation auditée' : ''}</h2>
      <p className="mt-1 text-[13px] text-gray-700">Vous les choisirez pour les entretiens.{showPortal ? ' Un accès au portail leur permet de répondre et d’envoyer des documents.' : ''}</p>
      {error && <div className="mt-3"><ErrorAlert message={error} /></div>}
      {actors.length === 0 ? <p className="mt-4 text-[13px] text-gray-700">Personne pour le moment.</p> : (
        <ul className="mt-2 divide-y divide-gray-200">
          {actors.map((a) => (
            <ActorRow key={a.id} actor={a} missionId={missionId} showPortal={showPortal} access={access.get((a.email ?? '').toLowerCase())}
              onInvite={() => onInvite({ name: a.name, email: a.email ?? '', jobTitle: a.job_title ?? undefined })} onManage={() => onInvite()} onEdit={() => setEditing(a)} />
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={`${PRIMARY_BUTTON} min-h-11 gap-2`} onClick={() => setEditing('new')}><Plus size={16} aria-hidden="true" /> Ajouter une personne</button>
        <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={() => setImporting(true)}>Importer un organigramme</button>
        {showPortal && <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={() => onInvite()}>Gérer les accès au portail</button>}
      </div>
      {editing && !removing && <ActorDialog actor={current} saving={saving} takenEmails={actors.filter((a) => a.id !== current?.id && a.email).map((a) => String(a.email).toLowerCase())} onSave={save} onDelete={current ? () => setRemoving(current) : undefined} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={removing !== null} title={`Retirer ${removing?.name ?? 'cette personne'} ?`} message="Son accès au portail, s’il existe, n’est pas supprimé." confirmLabel="Retirer" variant="danger" busy={saving} onConfirm={() => void confirmRemove()} onClose={() => setRemoving(null)} />
      {importing && (
        <OrgChartImportModal missionId={missionId} onClose={() => setImporting(false)}
          onAdd={async (people) => { for (const p of people) await add(p); setImporting(false) }} />
      )}
    </section>
  )
}
