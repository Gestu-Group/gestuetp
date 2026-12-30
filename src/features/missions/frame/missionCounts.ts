import { isAssessmentApproved, isAssessmentCompleted } from '../mission-constants'
import type { AssessmentStatus, ControlAssessment } from '../../../types/database.types'
import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'

export type CountedAssessment = Pick<ControlAssessment, 'control_id' | 'auditor_id' | 'conformity_level'> & { status: AssessmentStatus }

export interface ControlCounts {
  total: number
  /** Travail terminé par l'auditeur : validé ou à valider. */
  evaluated: number
  approved: number
  toValidate: number
  toEvaluate: number
}

export interface DomainCounts extends ControlCounts { id: string; name: string }

const WEIGHT: Record<string, number> = { c: 100, lc: 75, pc: 50, nc: 0 }

export function countControls(controlIds: string[], assessments: CountedAssessment[]): ControlCounts {
  const status = new Map(assessments.map((a) => [a.control_id, a.status]))
  const statuses = controlIds.map((id) => status.get(id))
  const evaluated = statuses.filter(isAssessmentCompleted).length
  const approved = statuses.filter(isAssessmentApproved).length
  return { total: controlIds.length, evaluated, approved, toValidate: evaluated - approved, toEvaluate: controlIds.length - evaluated }
}

/** Domaines du périmètre, sans les contrôles écartés ni les domaines devenus vides. */
export function scopeDomains(domains: DomainWithControls[], excluded: Set<string>, only?: Set<string>): DomainWithControls[] {
  return domains
    .map((d) => ({ ...d, controls: d.controls.filter((c) => !excluded.has(c.id) && (!only || only.has(c.id))) }))
    .filter((d) => d.controls.length > 0)
}

export function countDomains(domains: DomainWithControls[], assessments: CountedAssessment[]): DomainCounts[] {
  return domains.map((d) => ({ id: d.id, name: d.name, ...countControls(d.controls.map((c) => c.id), assessments) }))
}

/** Conformité pondérée des contrôles évalués, non applicables exclus. Null tant que rien ne se calcule. */
export function conformityOf(assessments: CountedAssessment[]): { score: number; basis: number } | null {
  const weights = assessments
    .filter((a) => isAssessmentCompleted(a.status) && a.conformity_level != null)
    .map((a) => WEIGHT[String(a.conformity_level)])
    .filter((w) => w !== undefined)
  if (weights.length === 0) return null
  return { score: Math.round(weights.reduce((s, w) => s + w, 0) / weights.length), basis: weights.length }
}
