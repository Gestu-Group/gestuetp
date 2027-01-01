import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import { longDate } from '../frame/missionDates'
import { TAG } from '../scoping/formStyles'
import { actionDueDate, isAfterDeadline } from './actionState'
import { actionTitle, carGravity, clientDueDate, gravityLabel, isClientLate, planViewOf } from './planModel'

const TAGS: Partial<Record<ActionPlanCAR['status'], string>> = {
  open: 'Réponse attendue', client_responded: 'Réponse à examiner', in_progress: 'Action en cours', proof_submitted: 'Preuve à vérifier', verified: 'Terminée', closed: 'Terminée sans preuve',
}

function detail(car: ActionPlanCAR): string {
  const due = clientDueDate(car)
  const reminded = car.last_reminder_at ? `, relancé le ${longDate(car.last_reminder_at, false)}` : ''
  switch (car.status) {
    case 'open': return `${due ? `Réponse attendue le ${longDate(due)}` : 'Réponse attendue'}${reminded}`
    case 'in_progress': return `${due ? `À terminer avant le ${longDate(due)}` : 'Sans échéance'}${reminded}`
    case 'client_responded': return car.client_target_date
      ? `Le client propose le ${longDate(car.client_target_date)}${isAfterDeadline(car) && car.deadline ? `, au lieu du ${longDate(car.deadline)}` : ''}` : 'Réponse reçue'
    case 'proof_submitted': return due ? `Échéance le ${longDate(due)}` : 'Preuve reçue'
    default: { const at = car.verified_at ?? actionDueDate(car); return at ? `Terminée le ${longDate(at)}` : 'Terminée' }
  }
}

interface TrackedActionRowProps { car: ActionPlanCAR; canDecide: boolean; busy: boolean; onOpen: () => void; onRemind: () => void }

export function TrackedActionRow({ car, canDecide, busy, onOpen, onRemind }: TrackedActionRowProps): JSX.Element {
  const late = isClientLate(car)
  const view = planViewOf(car)
  const title = actionTitle(car)
  const verb = canDecide && view === 'a-examiner' ? (car.status === 'proof_submitted' ? 'Vérifier' : 'Examiner') : 'Voir'
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 text-[13px] text-gray-700 [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-gray-900">{title}</h3><span className={`${TAG} ${view === 'a-examiner' ? 'bg-gold-50 text-gray-900' : 'bg-gray-100 text-gray-800'}`}>{TAGS[car.status]}</span></div>
        <p className={late ? 'font-semibold text-red-700' : ''}>{gravityLabel(carGravity(car))}. {detail(car)}</p>
      </div>
      <div className="flex gap-2">
        {view === 'client' && canDecide && <button type="button" className={`${SECONDARY_BUTTON} min-h-11 flex-1`} disabled={busy} aria-label={`Relancer le client : ${title}`} onClick={onRemind}>Relancer</button>}
        <button type="button" className={`${verb === 'Voir' ? SECONDARY_BUTTON : PRIMARY_BUTTON} min-h-11 flex-1`} aria-label={`${verb} : ${title}`} onClick={onOpen}>{verb}</button>
      </div>
    </li>
  )
}
