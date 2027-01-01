import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import { ACTION_RESPONSE_DAYS_DEFAULT } from '../../../lib/constants'
import type { MissionDetail } from '../useMissionDetail'
import { ResponseDelay } from './ResponseDelay'
import { informedText, usePlanServer } from './usePlanServer'

export function OpenFollowUpDialog({ mission, onClose, onOpened }: { mission: MissionDetail; onClose: () => void; onOpened: () => void }): JSX.Element {
  const toast = useToast()
  const server = usePlanServer(mission.id)
  const [days, setDays] = useState<number>(ACTION_RESPONSE_DAYS_DEFAULT)
  const [error, setError] = useState<string | null>(null)
  const open = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const res = await server.openFollowUp(days)
    if (res.error) { setError(res.error); return }
    toast.success('Suivi ouvert', { description: informedText(res.informed), duration: 8000 })
    onClose()
    onOpened()
  }
  return (
    <Modal open onClose={server.busy ? () => undefined : onClose} title="Ouvrir le suivi du plan ?">
      <form onSubmit={(e) => void open(e)} className="space-y-4 text-sm text-gray-800">
        <p>{mission.client.name} devra répondre à chaque action, puis envoyer une preuve. Une échéance plus proche que ce délai est repoussée d&rsquo;autant. Vous ne pourrez plus revenir à une simple remise.</p>
        <ResponseDelay days={days} disabled={server.busy} onChange={setDays} />
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={server.busy} onClick={onClose}>Annuler</button>
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={server.busy}>{server.busy ? 'Ouverture...' : 'Ouvrir le suivi'}</button>
        </div>
      </form>
    </Modal>
  )
}
