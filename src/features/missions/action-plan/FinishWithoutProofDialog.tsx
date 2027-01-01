import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'
import { ACTION_TEXT_MAX } from '../../../lib/constants'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { AREA, HINT, LABEL } from '../scoping/formStyles'

interface FinishWithoutProofDialogProps { title: string; busy: boolean; error: string | null; onClose: () => void; onFinish: (comment: string) => void }

export function FinishWithoutProofDialog({ title, busy, error, onClose, onFinish }: FinishWithoutProofDialogProps): JSX.Element {
  const [comment, setComment] = useState('')
  const [missing, setMissing] = useState(false)
  const finish = (e: FormEvent): void => {
    e.preventDefault()
    if (comment.trim().length < 5) { setMissing(true); return }
    setMissing(false)
    onFinish(comment)
  }
  return (
    <Modal open onClose={busy ? () => undefined : onClose} title="Terminer sans preuve ?">
      <form onSubmit={finish} className="space-y-4 text-sm text-gray-800">
        <p className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{title}</p>
        <p>L&rsquo;action sera terminée, avec la mention « sans preuve » dans le suivi et l&rsquo;export.</p>
        <div>
          <label htmlFor="finish-comment" className={LABEL}>Pourquoi il n&rsquo;y a pas de preuve</label>
          <p id="finish-aide" className={HINT}>Le client lira ce message.</p>
          <textarea id="finish-comment" aria-describedby="finish-aide" rows={4} maxLength={ACTION_TEXT_MAX} value={comment} disabled={busy} onChange={(e) => setComment(e.target.value)} className={AREA} />
        </div>
        {(missing || error) && <ErrorAlert message={missing ? 'Expliquez pourquoi, en quelques mots.' : error ?? ''} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={busy} onClick={onClose}>Annuler</button>
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={busy}>{busy ? 'Enregistrement...' : 'Terminer l’action'}</button>
        </div>
      </form>
    </Modal>
  )
}
