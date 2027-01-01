import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../components/ui/buttonStyles'
import { useToast } from '../../hooks/useToast'
import { invokeEdgeFunction } from '../../lib/invokeEdgeFunction'
import type { CabinetClient } from '../../types/database.types'

type Action = 'archive' | 'restore' | 'delete'

const TEXT: Record<Action, { title: string; label: string; done: string; message: string }> = {
  archive: {
    title: 'Archiver ce client ?', label: 'Archiver', done: 'Client archivé',
    message: 'Il quitte vos listes et ses utilisateurs ne pourront plus ouvrir le portail, y compris pour suivre leurs plans d’action. Les missions et les rapports sont conservés. Vous pourrez le rétablir.',
  },
  restore: {
    title: 'Rétablir ce client ?', label: 'Rétablir', done: 'Client rétabli',
    message: 'Il revient dans vos listes et les accès fermés par l’archivage sont rouverts.',
  },
  delete: {
    title: 'Supprimer ce client ?', label: 'Supprimer définitivement', done: 'Client supprimé',
    message: 'Cette action est définitive. Sa fiche, son historique d’audits et les comptes de ses utilisateurs sont effacés. Un client qui a une mission ne peut pas être supprimé : archivez-le.',
  },
}

/** Archiver, rétablir ou supprimer un client depuis sa fiche. */
export function ClientLifecycle({ client, onChanged }: { client: CabinetClient; onChanged: () => void }): JSX.Element {
  const toast = useToast()
  const navigate = useNavigate()
  const [asked, setAsked] = useState<Action | null>(null)
  const [busy, setBusy] = useState(false)

  const confirm = async (): Promise<void> => {
    if (!asked) return
    setBusy(true)
    const res = await invokeEdgeFunction('update-client', { id: client.id, action: asked })
    setBusy(false)
    setAsked(null)
    if (!res.ok) { toast.error(res.status && res.error ? res.error : 'Rien n’a été modifié. Réessayez dans un instant.'); return }
    toast.success(`${TEXT[asked].done} : ${client.client_name}`)
    if (asked === 'delete') navigate('/clients')
    else onChanged()
  }

  return (
    <div className="flex flex-wrap gap-2">
      {client.archived_at
        ? <button type="button" className={`${PRIMARY_BUTTON} min-h-11`} onClick={() => setAsked('restore')}>Rétablir</button>
        : <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={() => setAsked('archive')}>Archiver</button>}
      <button type="button" className={`${SECONDARY_BUTTON} min-h-11 text-red-700`} onClick={() => setAsked('delete')}>Supprimer</button>
      {asked && (
        <ConfirmDialog open title={TEXT[asked].title} message={TEXT[asked].message} confirmLabel={TEXT[asked].label} busy={busy}
          variant={asked === 'delete' ? 'danger' : 'default'} confirmWord={asked === 'delete' ? client.client_name : undefined}
          onConfirm={() => void confirm()} onClose={() => setAsked(null)} />
      )}
    </div>
  )
}
