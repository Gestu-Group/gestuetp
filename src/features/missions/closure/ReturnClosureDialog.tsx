import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'

interface ReturnClosureDialogProps { busy: boolean; error: string | null; onConfirm: (note: string) => void; onClose: () => void }

/** L'associé renvoie la conclusion au chef de mission avant de clôturer. */
export function ReturnClosureDialog({ busy, error, onConfirm, onClose }: ReturnClosureDialogProps): JSX.Element {
  const [note, setNote] = useState('')
  const submit = (e: FormEvent): void => { e.preventDefault(); if (note.trim()) onConfirm(note.trim()) }
  return (
    <Modal open onClose={onClose} title="Demander une modification">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="motif-cloture" className="block text-sm font-semibold text-gray-900">Ce qu&rsquo;il faut modifier</label>
          <p id="motif-aide" className="text-[13px] text-gray-600">Le chef de mission reçoit ce message.</p>
          <textarea id="motif-cloture" aria-describedby="motif-aide" rows={4} maxLength={2000} required value={note} disabled={busy} onChange={(e) => setNote(e.target.value)} className="mt-1.5 w-full rounded-lg border border-gray-400 px-3 py-2 text-sm" />
        </div>
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>Annuler</button>
          <button type="submit" className={PRIMARY_BUTTON} disabled={busy || !note.trim()}>{busy ? 'Envoi...' : 'Envoyer'}</button>
        </div>
      </form>
    </Modal>
  )
}
