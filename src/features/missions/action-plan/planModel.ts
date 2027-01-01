import { ACTION_DEADLINE_DAYS } from '../../../lib/constants'
import type { ActionPlanItem, CoveredFinding, MissionActionPlan } from '../../../types/database.types'
import { getEffectiveClassification, type ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import { actionDueDate, isActionDone, isActionLate, todayIso } from './actionState'
import { awaitsTeam } from './actionStatus'

/** Règles du plan d'action partagées par la préparation, le suivi et la prochaine action. */

export interface PlanFinding extends CoveredFinding { id: string }
export interface PlanItem extends ActionPlanItem { findings: PlanFinding[] }
export interface PlanData { plan: MissionActionPlan | null; items: PlanItem[]; cars: ActionPlanCAR[] }

export type Gravity = 'major_nc' | 'minor_nc' | 'observation'
const GRAVITIES: readonly Gravity[] = ['major_nc', 'minor_nc', 'observation']
export const GRAVITY_GROUPS: readonly { value: Gravity; title: string; short: string }[] = [
  { value: 'major_nc', title: 'Non-conformités majeures', short: 'Majeure' },
  { value: 'minor_nc', title: 'Non-conformités mineures', short: 'Mineure' },
  { value: 'observation', title: 'Points d’attention', short: 'Point d’attention' },
]
export const gravityLabel = (g: Gravity): string => GRAVITY_GROUPS.find((x) => x.value === g)?.short ?? ''

/** L'écart le plus grave donne sa gravité à l'action. */
export const gravityOf = (item: Pick<PlanItem, 'findings'>): Gravity =>
  GRAVITIES.find((g) => item.findings.some((f) => f.classification === g)) ?? 'observation'
export const carGravity = (car: ActionPlanCAR): Gravity =>
  GRAVITIES.find((g) => g === getEffectiveClassification(car)) ?? 'observation'

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Sans date choisie, l'échéance part du jour de l'envoi. */
export const itemDeadline = (item: Pick<PlanItem, 'deadline' | 'findings'>, sentOn = todayIso()): string =>
  item.deadline ?? addDays(sentOn, gravityOf(item) === 'major_nc' ? ACTION_DEADLINE_DAYS.major : ACTION_DEADLINE_DAYS.other)

/** Une date choisie est dépassée depuis : l'envoi est refusé tant qu'elle n'est pas changée. */
export const isItemPast = (item: Pick<PlanItem, 'deadline' | 'state'>): boolean =>
  item.state === 'kept' && item.deadline !== null && item.deadline < todayIso()

export interface DraftSummary { kept: number; findings: number; major: number; past: number }
export function summarizeDraft(items: PlanItem[]): DraftSummary {
  const kept = items.filter((i) => i.state === 'kept')
  return {
    kept: kept.length, findings: kept.reduce((n, i) => n + i.findings.length, 0),
    major: kept.filter((i) => gravityOf(i) === 'major_nc').length, past: items.filter(isItemPast).length,
  }
}

/** Écarts couverts : la copie faite à l'envoi, sinon le constat d'origine. */
export function coveredBy(car: ActionPlanCAR): CoveredFinding[] {
  if (car.covered_findings?.length) return car.covered_findings
  return [{
    control_code: car.control_code, control_name: car.control_name, classification: carGravity(car), description: car.description,
    risk: car.finding?.risk ?? null, recommendation: car.finding?.recommendation ?? null,
  }]
}

const firstLine = (text: string | null | undefined): string | null => text?.trim().split('\n')[0] || null
/** Ce qu'il faut faire. Une action plus ancienne n'a pas de titre : sa recommandation le remplace. */
export const actionTitle = (car: ActionPlanCAR): string =>
  car.title ?? firstLine(coveredBy(car)[0].recommendation) ?? car.control_name ?? car.code

export const PLAN_VIEWS = ['a-examiner', 'client', 'terminees'] as const
export type PlanView = (typeof PLAN_VIEWS)[number]
export const parsePlanView = (v: string | null): PlanView | undefined => PLAN_VIEWS.find((x) => x === v)
export const planViewOf = (car: Pick<ActionPlanCAR, 'status'>): PlanView =>
  isActionDone(car) ? 'terminees' : awaitsTeam(car) ? 'a-examiner' : 'client'

/** Le client aurait déjà dû répondre, ou terminer l'action. */
export function isClientLate(car: ActionPlanCAR): boolean {
  if (planViewOf(car) !== 'client') return false
  return car.status === 'open' && car.response_due_date !== null ? car.response_due_date < todayIso() : isActionLate(car)
}

/** Date attendue du client : sa réponse, puis l'action elle-même. */
export const clientDueDate = (car: ActionPlanCAR): string | null =>
  car.status === 'open' ? car.response_due_date ?? actionDueDate(car) : actionDueDate(car)

export interface PlanCounts { total: number; toExamine: number; proofs: number; answers: number; withClient: number; late: number; done: number }
export function countActions(cars: ActionPlanCAR[]): PlanCounts {
  const n = (test: (c: ActionPlanCAR) => boolean): number => cars.filter(test).length
  return {
    total: cars.length, toExamine: n((c) => planViewOf(c) === 'a-examiner'), proofs: n((c) => c.status === 'proof_submitted'), answers: n((c) => c.status === 'client_responded'),
    withClient: n((c) => planViewOf(c) === 'client'), late: n(isClientLate), done: n(isActionDone),
  }
}

/** Retards, puis gravité, puis date la plus proche. */
export function byPriority(a: ActionPlanCAR, b: ActionPlanCAR): number {
  const last = '9999-12-31'
  return Number(isClientLate(b)) - Number(isClientLate(a))
    || GRAVITIES.indexOf(carGravity(a)) - GRAVITIES.indexOf(carGravity(b))
    || (clientDueDate(a) ?? last).localeCompare(clientDueDate(b) ?? last) || a.code.localeCompare(b.code)
}

/** Où en est le plan, pour les étapes et la prochaine action. */
export interface PlanState {
  phase: 'draft' | 'delivered' | 'followed'
  /** Les actions ont été proposées : sinon, leur nombre est inconnu. */
  prepared: boolean
  /** Aucun écart dans la mission : il n'y a rien à envoyer. */
  empty: boolean
  followUp: boolean
  sentAt: string | null
  draft: DraftSummary
  counts: PlanCounts
}
export function planState({ plan, items, cars }: PlanData): PlanState {
  const sent = Boolean(plan?.sent_at)
  const followUp = plan?.follow_up ?? true
  const prepared = Boolean(plan?.prepared_at)
  return {
    phase: !sent ? 'draft' : followUp ? 'followed' : 'delivered', prepared, empty: !sent && prepared && items.length === 0, followUp, sentAt: plan?.sent_at ?? null,
    draft: summarizeDraft(items), counts: countActions(cars),
  }
}
