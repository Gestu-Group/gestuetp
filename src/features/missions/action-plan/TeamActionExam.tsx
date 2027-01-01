import { useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import { CARD, CARD_TITLE, TEXT_LINK } from '../frame/frameStyles'
import { longDate } from '../frame/missionDates'
import type { MissionDetail } from '../useMissionDetail'
import { ActionDecisionForm } from './ActionDecisionForm'
import { ActionHistory } from './ActionHistory'
import { isActionDone } from './actionState'
import { awaitsTeam } from './actionStatus'
import { ClientAnswer } from './ClientAnswer'
import { CoveredFindings } from './CoveredFindings'
import { FinishWithoutProofDialog } from './FinishWithoutProofDialog'
import { actionTitle, carGravity, clientDueDate, gravityLabel } from './planModel'
import { useActionEvents } from './useActionEvents'
import { usePlanServer, type DecisionAction } from './usePlanServer'

interface TeamActionExamProps {
  mission: MissionDetail
  car: ActionPlanCAR
  canDecide: boolean
  onBack: () => void
  onDecided: () => void
  onRefetch: () => void
}

const DONE: Record<DecisionAction, string> = {
  accept: 'Réponse acceptée', reject: 'Réponse non retenue', request_precision: 'Précision demandée', accept_proof: 'Action terminée', reject_proof: 'Autre preuve demandée', close_without_proof: 'Action terminée sans preuve',
}

/** Une action : ce que le client a envoyé, la décision de l'équipe, et l'écart d'origine à côté. */
export function TeamActionExam({ mission, car, canDecide, onBack, onDecided, onRefetch }: TeamActionExamProps): JSX.Element {
  const toast = useToast()
  const server = usePlanServer(mission.id)
  const history = useActionEvents(car.id, car.updated_at)
  // Gardé ici : le message reste si l'action est relue après un refus.
  const [comment, setComment] = useState('')
  const [finishing, setFinishing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); window.scrollTo(0, 0) }, [])

  const decide = async (action: DecisionAction, text: string): Promise<void> => {
    setError(null)
    const res = await server.decide(car, action, text)
    // L'action a pu changer entre-temps : on la relit pour montrer son état réel.
    if (res.error) { setError(res.error); onRefetch(); return }
    toast.success(DONE[action], { description: 'Le client est prévenu s’il a accès au portail.' })
    onDecided()
  }
  const due = clientDueDate(car)
  const waiting = awaitsTeam(car)
  return (
    <div className="space-y-5">
      <button type="button" className={`${TEXT_LINK} min-h-11 gap-1.5`} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Toutes les actions</button>
      <header>
        <h2 ref={titleRef} tabIndex={-1} className="text-xl font-bold text-gray-900 outline-none [overflow-wrap:anywhere]">{actionTitle(car)}</h2>
        <p className="text-[13px] text-gray-700">{gravityLabel(carGravity(car))}, action {car.code}{isActionDone(car) || !due ? '' : car.status === 'open' ? `, réponse attendue le ${longDate(due)}` : `, échéance le ${longDate(due)}`}</p>
      </header>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <ClientAnswer car={car} history={history} clientId={mission.client_id} />
          {waiting && canDecide && <ActionDecisionForm key={car.updated_at} car={car} busy={server.busy} error={finishing ? null : error} comment={comment} onComment={setComment} onDecide={(a, c) => void decide(a, c)} />}
          {waiting && !canDecide && <p className={`${CARD} text-[13px] text-gray-800`}>Le chef de mission ou l&rsquo;associé se prononce sur cet envoi.</p>}
          <ActionHistory createdAt={car.created_at} history={history} viewer="team" />
        </div>
        <div className="min-w-0 space-y-5">
          <CoveredFindings car={car} />
          {canDecide && !isActionDone(car) && (
            <section className={`${CARD} text-[13px] text-gray-800`}>
              <h3 className={CARD_TITLE}>Pas de preuve possible ?</h3>
              <p className="mt-1">Vous pouvez terminer l&rsquo;action en expliquant pourquoi.</p>
              <button type="button" className={`${SECONDARY_BUTTON} mt-3 min-h-11 w-full`} onClick={() => { setError(null); setFinishing(true) }}>Terminer sans preuve</button>
            </section>
          )}
        </div>
      </div>
      {finishing && <FinishWithoutProofDialog title={actionTitle(car)} busy={server.busy} error={error} onClose={() => setFinishing(false)} onFinish={(c) => void decide('close_without_proof', c)} />}
    </div>
  )
}
