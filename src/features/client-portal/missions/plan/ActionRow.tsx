import { ChevronRight } from 'lucide-react'
import type { ActionPlanCAR } from '../../../reports/generateActionPlanXLSX'
import { actionDueDate, isActionLate } from '../../../missions/action-plan/actionState'
import { formatDate } from '../results/clientResults'
import { actionRequest, actionTitle, classificationLabel, isAnswerLate, isProofBack, isSentBack, viewOf } from './clientPlan'

function timing(car: ActionPlanCAR): string | null {
  const due = actionDueDate(car)
  switch (viewOf(car)) {
    case 'a-repondre':
      if (car.response_due_date) return `${isAnswerLate(car) ? 'En retard : réponse attendue' : 'Réponse attendue'} le ${formatDate(car.response_due_date)}`
      return due && `Échéance de l'action : ${formatDate(due)}`
    case 'a-realiser': return due && `${isActionLate(car) ? 'En retard : à terminer' : 'À terminer'} au plus tard le ${formatDate(due)}`
    case 'en-examen':
      if (car.status === 'proof_submitted') return 'Preuve envoyée, en cours de vérification'
      return car.client_target_date && `Vous avez proposé le ${formatDate(car.client_target_date)}`
    case 'terminees': return due && `Date prévue : ${formatDate(due)}`
  }
}

interface Props {
  car: ActionPlanCAR
  canContribute: boolean
  onOpen: (id: string) => void
}

export function ActionRow({ car, canContribute, onOpen }: Props): JSX.Element {
  const view = viewOf(car)
  const proofBack = isProofBack(car)
  const back = isSentBack(car) || proofBack
  const toDo = view === 'a-repondre' ? 'Répondre' : view === 'a-realiser' ? 'Terminer' : null
  const verb = !toDo || !canContribute ? 'Consulter' : back ? 'Compléter' : toDo
  const late = isAnswerLate(car) || (view === 'a-realiser' && isActionLate(car))
  const when = timing(car)
  return (
    <li>
      <button type="button" onClick={() => onOpen(car.id)} aria-label={`${verb} : ${car.control_code ?? car.code}, ${actionTitle(car)}`}
        className="w-full text-left px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-x-4 gap-y-2 hover:bg-forest-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-700">
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[12px] font-semibold text-forest-700">{car.control_code ?? car.code}</span>
            <span className="text-[12px] text-gray-600">{classificationLabel(car)}</span>
            {back && (
              <span className="text-[12px] font-semibold text-[#7A5C10] bg-gold-50 rounded-full px-2 py-0.5">
                {proofBack ? 'Preuve à compléter' : car.verification_status === 'rejected' ? 'Réponse non retenue' : 'Précision demandée'}
              </span>
            )}
          </span>
          <span className="block text-[13.5px] font-medium text-gray-900 break-words">{actionTitle(car)}</span>
          <span className="text-[13px] text-gray-600 break-words line-clamp-2">{actionRequest(car)}</span>
          {when && <span className={`block text-[12.5px] mt-0.5 ${late ? 'font-semibold text-[#A93226]' : 'text-gray-600'}`}>{when}</span>}
        </span>
        <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-forest-700 shrink-0">{verb} <ChevronRight size={14} aria-hidden="true" /></span>
      </button>
    </li>
  )
}
