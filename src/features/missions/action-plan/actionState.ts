import type { CARStatus } from '../../../types/database.types'

/** Champs qui suffisent pour situer une action corrective dans le temps. */
export interface ActionDates {
  status: CARStatus | string
  deadline: string | null
  client_target_date: string | null
}

export const isActionDone = (a: Pick<ActionDates, 'status'>): boolean => a.status === 'verified' || a.status === 'closed'

/** Remise au client sans suivi : ni réponse, ni preuve, ni retard. */
export const isDelivered = (a: Pick<ActionDates, 'status'>): boolean => a.status === 'delivered'

/** Le plan du client a été accepté, à coup sûr : une action close sans preuve a pu l'être sans plan. */
const isPlanAccepted = (a: Pick<ActionDates, 'status'>): boolean =>
  a.status === 'verified' || a.status === 'in_progress' || a.status === 'proof_submitted'

/** Date à tenir. Celle proposée par le client ne compte qu'une fois sa réponse acceptée. */
export const actionDueDate = (a: ActionDates): string | null =>
  isPlanAccepted(a) ? a.client_target_date ?? a.deadline : a.deadline ?? a.client_target_date

export const todayIso = (): string => new Date().toISOString().slice(0, 10)

/** En retard le lendemain de la date à tenir, partout dans la plateforme. */
export function isActionLate(a: ActionDates): boolean {
  const due = actionDueDate(a)
  return !isActionDone(a) && !isDelivered(a) && due !== null && due < todayIso()
}

/** Le client propose une date après l'échéance demandée. */
export const isAfterDeadline = (a: Pick<ActionDates, 'deadline' | 'client_target_date'>): boolean =>
  a.deadline !== null && a.client_target_date !== null && a.client_target_date > a.deadline
