import { getEffectiveClassification, type ActionPlanCAR } from '../../../reports/generateActionPlanXLSX'
import { actionTitle } from '../../../missions/action-plan/planModel'
import { awaitsTeam } from '../../../missions/action-plan/actionStatus'
import { actionDueDate, isActionDone, isActionLate, isDelivered, todayIso } from '../../../missions/action-plan/actionState'

/** Où en est une action pour le client. */
export type PlanView = 'a-repondre' | 'a-realiser' | 'en-examen' | 'terminees'
export const PLAN_VIEWS: readonly PlanView[] = ['a-repondre', 'a-realiser', 'en-examen', 'terminees']
export const parsePlanView = (v: string | null): PlanView | undefined => PLAN_VIEWS.find((x) => x === v)

export function viewOf(car: Pick<ActionPlanCAR, 'status'>): PlanView {
  if (isActionDone(car) || isDelivered(car)) return 'terminees'
  if (car.status === 'in_progress') return 'a-realiser'
  return awaitsTeam(car) ? 'en-examen' : 'a-repondre'
}

/** L'équipe d'audit a renvoyé l'action : précision demandée, ou réponse non retenue. */
export const isSentBack = (car: Pick<ActionPlanCAR, 'status' | 'verified_at' | 'verification_status'>): boolean =>
  car.status === 'open' && car.verified_at !== null && car.verification_status !== 'accepted'

/** Plan accepté, mais la dernière preuve ne suffit pas. */
export const isProofBack = (car: Pick<ActionPlanCAR, 'status' | 'verification_status'>): boolean =>
  car.status === 'in_progress' && car.verification_status === 'rejected'

/** Le client a quelque chose à faire maintenant : répondre, compléter une preuve ou rattraper un retard. */
export const needsClient = (car: Pick<ActionPlanCAR, 'status' | 'verification_status' | 'deadline' | 'client_target_date'>): boolean =>
  viewOf(car) === 'a-repondre' || isProofBack(car) || (viewOf(car) === 'a-realiser' && isActionLate(car))

export const isAnswerLate = (car: Pick<ActionPlanCAR, 'status' | 'response_due_date'>): boolean =>
  viewOf(car) === 'a-repondre' && car.response_due_date !== null && car.response_due_date < todayIso()

export function countPlan(cars: ActionPlanCAR[]): Record<PlanView, number> & { total: number; late: number; urgent: number } {
  const n = (view: PlanView): number => cars.filter((c) => viewOf(c) === view).length
  return { 'a-repondre': n('a-repondre'), 'a-realiser': n('a-realiser'), 'en-examen': n('en-examen'), terminees: n('terminees'), total: cars.length, late: cars.filter(isAnswerLate).length, urgent: cars.filter((c) => viewOf(c) === 'a-realiser' && needsClient(c)).length }
}

/** La plus urgente en premier : date limite de réponse tant qu'elle est attendue, puis date à tenir. */
export function byUrgency(a: ActionPlanCAR, b: ActionPlanCAR): number {
  const last = '9999-12-31'
  const answerBy = (c: ActionPlanCAR): string => (viewOf(c) === 'a-repondre' ? c.response_due_date : null) ?? last
  return answerBy(a).localeCompare(answerBy(b))
    || (actionDueDate(a) ?? last).localeCompare(actionDueDate(b) ?? last)
    || a.code.localeCompare(b.code)
}

export { actionTitle }
/** Ce qui explique l'action : le constat. La recommandation sert déjà de titre aux actions anciennes. */
export const actionRequest = (car: ActionPlanCAR): string => car.description

export const CLASSIFICATIONS = [
  { value: 'major_nc', label: 'Écart majeur' }, { value: 'minor_nc', label: 'Écart mineur' }, { value: 'observation', label: 'Observation' },
]
export const classificationLabel = (car: ActionPlanCAR): string | undefined =>
  CLASSIFICATIONS.find((c) => c.value === getEffectiveClassification(car))?.label

export interface ActionAnswer {
  action: string
  targetDate: string
  delayReason: string
  responsibleId: string
  rootCause: string
}

export const needsDelayReason = (targetDate: string, deadline: string | null): boolean =>
  targetDate !== '' && deadline !== null && targetDate > deadline

export type AnswerField = 'action' | 'targetDate' | 'delayReason'

/** Mêmes règles que le serveur (respond-car). */
export function answerProblems(a: ActionAnswer, deadline: string | null): Partial<Record<AnswerField, string>> {
  return {
    ...(a.action.trim() ? {} : { action: 'Décrivez l\'action prévue.' }),
    ...(!a.targetDate ? { targetDate: 'Choisissez une date.' } : a.targetDate < todayIso() ? { targetDate: 'Choisissez une date à venir.' } : {}),
    ...(needsDelayReason(a.targetDate, deadline) && !a.delayReason.trim() ? { delayReason: 'Expliquez ce délai.' } : {}),
  }
}
