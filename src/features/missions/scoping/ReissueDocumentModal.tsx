import { useState } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'

interface Props {
  documentName: string
  busy: boolean
  onClose: () => void
  /** Message d'erreur à afficher, ou null si la demande est partie. */
  onConfirm: (reason: string) => Promise<string | null>
}

const MAX = 2000

/** L'équipe demande au client une autre version d'un document reçu. */
export function ReissueDocumentModal({ documentName, busy, onClose, onConfirm }: Props): JSX.Element {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = async (): Promise<void> => {
    if (!reason.trim()) { setError('Dites au client ce qui manque ou ne convient pas.'); return }
    setError(await onConfirm(reason.trim()))
  }

  return (
    <Modal open onClose={onClose} title="Demander une autre version">
      <div className="space-y-4">
        <p className="text-sm text-gray-700 break-words">Document : <strong>{documentName}</strong></p>
        {error && <ErrorAlert message={error} />}
        <div>
          <label htmlFor="reissue-reason" className="block text-sm font-semibold text-gray-900">Message au client</label>
          <p id="reissue-aide" className="text-[13px] text-gray-600 mb-1.5">Il le lira dans son portail. Le fichier déjà reçu reste au dossier, et le client a au moins 15 jours pour répondre.</p>
          <textarea id="reissue-reason" aria-describedby="reissue-aide" rows={4} maxLength={MAX} value={reason} disabled={busy}
            onChange={(e) => { setReason(e.target.value); setError(null) }} className="w-full text-sm border border-gray-400 rounded-lg px-3 py-2" />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50">Annuler</button>
          <button type="button" onClick={() => void submit()} disabled={busy} className="px-4 py-2 text-sm font-semibold text-white bg-forest-700 rounded-lg hover:bg-forest-900 disabled:opacity-50">
            {busy ? 'Envoi en cours' : 'Demander'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
