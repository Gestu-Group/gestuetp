import { useState, type FormEvent } from 'react'
import { Modal } from '../../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import type { ClientContact, ClientContactInsert } from '../../../../types/database.types'
import { CHECK, INPUT, LABEL } from '../formStyles'

export type ActorValues = Omit<ClientContactInsert, 'mission_id'>

interface ActorDialogProps {
  /** Absent pour une nouvelle personne. */
  actor: ClientContact | null
  saving: boolean
  onSave: (values: ActorValues) => Promise<boolean>
  onDelete?: () => void
  onClose: () => void
}

type TextField = 'name' | 'job_title' | 'department' | 'email' | 'phone'
const FIELDS: { key: TextField; label: string; type: string; wide?: boolean }[] = [
  { key: 'name', label: 'Nom complet', type: 'text', wide: true },
  { key: 'job_title', label: 'Fonction', type: 'text' },
  { key: 'department', label: 'Direction ou service', type: 'text' },
  { key: 'email', label: 'Adresse e-mail', type: 'email' },
  { key: 'phone', label: 'Téléphone', type: 'tel' },
]

export function ActorDialog({ actor, saving, onSave, onDelete, onClose }: ActorDialogProps): JSX.Element {
  const [draft, setDraft] = useState<Record<TextField, string>>({
    name: actor?.name ?? '', job_title: actor?.job_title ?? '', department: actor?.department ?? '', email: actor?.email ?? '', phone: actor?.phone ?? '',
  })
  const [primary, setPrimary] = useState(actor?.is_primary ?? false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!draft.name.trim()) { setError('Indiquez le nom de la personne.'); return }
    const orNull = (k: TextField): string | null => draft[k].trim() || null
    const saved = await onSave({ name: draft.name.trim(), job_title: orNull('job_title'), department: orNull('department'), email: orNull('email'), phone: orNull('phone'), is_primary: primary })
    if (saved) onClose()
    else setError('Enregistrement impossible. Vérifiez les champs, puis réessayez.')
  }

  return (
    <Modal open onClose={onClose} title={actor ? 'Modifier cette personne' : 'Ajouter une personne'}>
      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <div key={f.key} className={f.wide ? 'sm:col-span-2' : ''}>
              <label htmlFor={`personne-${f.key}`} className={LABEL}>{f.label}</label>
              <input id={`personne-${f.key}`} type={f.type} className={INPUT} value={draft[f.key]} onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))} />
            </div>
          ))}
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] text-gray-900"><input type="checkbox" className={CHECK} checked={primary} onChange={(e) => setPrimary(e.target.checked)} /> Interlocuteur principal</label>
        {error && <p role="alert" className="text-[13px] font-semibold text-red-700">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          {onDelete && <button type="button" className="mr-auto min-h-11 text-[13px] font-semibold text-red-700 underline underline-offset-2" disabled={saving} onClick={onDelete}>Retirer</button>}
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={onClose}>Annuler</button>
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={saving}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  )
}
