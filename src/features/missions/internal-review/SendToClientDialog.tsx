import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import { OBSERVATION_DAYS_OPTIONS } from '../../../lib/constants'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'
import { plural } from '../../../lib/plural'
import type { MissionDetail } from '../useMissionDetail'

interface SendToClientDialogProps { mission: MissionDetail; count: number; onClose: () => void; onSent: () => void }

export function SendToClientDialog({ mission, count, onClose, onSent }: SendToClientDialogProps): JSX.Element {
  const toast = useToast()
  const [days, setDays] = useState<number>(15)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await invokeEdgeFunction('send-to-client-review', { mission_id: mission.id, response_days: days, comment: comment.trim() || null })
    setBusy(false)
    if (!res.ok) {
      console.error('send-to-client-review:', res.error)
      setError(res.status && res.error ? res.error : 'Le service ne répond pas. Réessayez dans un instant.')
      return
    }
    toast.success('Résultats transmis au client')
    onClose()
    onSent()
  }

  return (
    <Modal open onClose={busy ? () => undefined : onClose} title="Transmettre les résultats au client ?">
      <form onSubmit={(e) => void send(e)} className="space-y-4 text-sm text-gray-800">
        <p>{mission.client.name} lit {plural(count, 'résultat', 'résultats')} et peut envoyer des observations. Vous restez responsable des conclusions : sa réponse n’est pas obligatoire pour clôturer.</p>
        <div>
          <label htmlFor="delai-reponse" className="block font-semibold text-gray-900">Délai pour répondre</label>
          <select id="delai-reponse" value={days} disabled={busy} onChange={(e) => setDays(Number(e.target.value))} className="mt-1.5 min-h-11 w-full">
            {OBSERVATION_DAYS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="message-client" className="block font-semibold text-gray-900">Message au client</label>
          <p id="message-aide" className="text-[13px] text-gray-600">Facultatif. Il est joint à l’e-mail.</p>
          <textarea id="message-client" aria-describedby="message-aide" rows={3} maxLength={500} value={comment} disabled={busy} onChange={(e) => setComment(e.target.value)} className="mt-1.5 w-full rounded-lg border border-gray-400 px-3 py-2" />
        </div>
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onClose}>Annuler</button>
          <button type="submit" className={PRIMARY_BUTTON} disabled={busy}>{busy ? 'Envoi...' : 'Transmettre'}</button>
        </div>
      </form>
    </Modal>
  )
}
