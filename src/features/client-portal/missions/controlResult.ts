import type { FindingClassification } from '../../../types/database.types'
import { conformityScore } from '../../../lib/conformity'
import { CONFORMITY_LEVELS } from '../../missions/mission-constants'

/** Résultat d'un contrôle tel qu'il est présenté au client. */
export type ControlResult = FindingClassification | 'conforme' | 'not_applicable' | 'not_rated'

interface RatedControl {
  assessmentId: string | null
  classification: FindingClassification | null
  conformityLevel: string | null
}

const RESULT_BY_LEVEL: Record<string, ControlResult> = {
  c: 'conforme', lc: 'observation', pc: 'minor_nc', nc: 'major_nc', na: 'not_applicable',
}

/**
 * Un écart ou un point fort constaté l'emporte. Sinon c'est le niveau donné par l'auditeur qui
 * décide : un contrôle « non conforme » sans constat rédigé n'est jamais présenté comme conforme.
 */
export function controlResult({ classification, conformityLevel }: Omit<RatedControl, 'assessmentId'>): ControlResult {
  if (classification && classification !== 'observation') return classification
  const byLevel = conformityLevel ? RESULT_BY_LEVEL[conformityLevel] : undefined
  if (byLevel === 'conforme' || byLevel === 'not_applicable') return byLevel
  return classification ?? byLevel ?? 'not_rated'
}

/** Sans constat, le niveau de l'auditeur sert de libellé (« Largement », « Non conforme »...). */
export function levelLabel({ classification, conformityLevel }: Omit<RatedControl, 'assessmentId'>): string | null {
  if (classification) return null
  return CONFORMITY_LEVELS.find((l) => l.key === conformityLevel)?.label ?? null
}

export function isConforme(c: Omit<RatedControl, 'assessmentId'>): boolean {
  const result = controlResult(c)
  return result === 'conforme' || (result === 'strength' && c.conformityLevel === 'c')
}

export interface ResultStats {
  total: number
  conformes: number
  observations: number
  minorNc: number
  majorNc: number
  strengths: number
  /** Même calcul que l'auditeur ; null tant qu'aucun contrôle n'est noté. */
  score: number | null
}

export function resultStats(controls: RatedControl[]): ResultStats {
  const rated = controls.filter((c) => c.assessmentId !== null)
  const count = (result: ControlResult): number => rated.filter((c) => controlResult(c) === result).length
  return {
    total: controls.length,
    conformes: rated.filter(isConforme).length,
    observations: count('observation'),
    minorNc: count('minor_nc'),
    majorNc: count('major_nc'),
    strengths: count('strength'),
    score: conformityScore(rated.map((c) => c.conformityLevel)),
  }
}
