import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import { ACTION_RESPONSE_DAYS_DEFAULT } from '../../../lib/constants'
import { plural } from '../../../lib/plural'
import type { MissionDetail } from '../useMissionDetail'
import type { DraftSummary } from './planModel'
import { ResponseDelay } from './ResponseDelay'
import { informedText, usePlanServer } from './usePlanServer'

interface SendPlanDialogProps {
  mission: MissionDetail
  summary: DraftSummary
  followUp: boolean
  /** Version du plan relue : le serveur refuse l'envoi si un collègue l'a changée depuis. */
  seenAt: string
  onClose: () => void
  onSent: () => void
}

/** Envoi au client, ou simple remise. Le plan ne se modifie plus ensuite. */
export function SendPlanDialog({ mission, summary, followUp, seenAt, onClose, onSent }: SendPlanDialogProps): JSX.Element {
  const toast = useToast()
  const server = usePlanServer(mission.id)
  const [days, setDays] = useState<number>(ACTION_RESPONSE_DAYS_DEFAULT)
  // Le plan relu à l'écran avant d'ouvrir la fenêtre : un changement arrivé depuis doit être relu.
  const [read] = useState(seenAt)
  const [error, setError] = useState<string | null>(null)
  const own = mission.client_id === mission.cabinet_id
  const blocked = summary.kept === 0 ? 'Le plan ne contient aucune action.' : summary.past > 0 ? `${plural(summary.past, 'échéance est passée', 'échéances sont passées')}. Changez-${summary.past > 1 ? 'les' : 'la'} avant de continuer.` : null

  const send = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const res = await server.send(days, read)
    // Le plan est relu aussi après un refus : il a pu partir ou changer.
    if (res.error) { setError(res.error); onSent(); return }
    toast.success(followUp ? 'Plan envoyé' : 'Plan remis', own ? undefined : { description: informedText(res.informed), duration: 8000 })
    onClose()
    onSent()
  }

  return (
    <Modal open onClose={server.busy ? () => undefined : onClose} title={`${followUp ? 'Envoyer' : 'Remettre'} le plan à ${mission.client.name} ?`}>
      <form onSubmit={(e) => void send(e)} className="space-y-4 text-sm text-gray-800">
        <p className="font-semibold text-gray-900">{plural(summary.kept, 'action', 'actions')}{summary.major > 0 ? `, dont ${plural(summary.major, 'majeure', 'majeures')}` : ''}</p>
        {followUp ? <ResponseDelay days={days} disabled={server.busy} onChange={setDays} /> : (
          <p className="rounded-lg border border-gray-300 bg-gray-50 p-3"><span className="block font-semibold text-gray-900">Ce plan ne sera pas suivi</span>Le client ne pourra ni répondre ni envoyer de preuve. Aucun rappel ne partira. Vous pourrez ouvrir un suivi plus tard.</p>
        )}
        <p>{own ? '' : 'Les personnes de l’organisation qui ont accès à la mission sont prévenues. '}Ensuite, les actions ne se modifient plus.</p>
        {(error ?? blocked) && <ErrorAlert message={error ?? blocked ?? ''} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={server.busy} onClick={onClose}>Annuler</button>
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={server.busy || blocked !== null}>{server.busy ? 'Envoi...' : followUp ? 'Envoyer le plan' : 'Remettre le plan'}</button>
        </div>
      </form>
    </Modal>
  )
}
