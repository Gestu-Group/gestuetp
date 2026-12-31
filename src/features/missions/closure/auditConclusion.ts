import type { ControlAssessment } from '../../../types/database.types'
import { plural } from '../../../lib/plural'

export type ConclusionKey = 'conformant' | 'partially_conformant' | 'non_conformant'

export const CONCLUSIONS: { key: ConclusionKey; label: string }[] = [
  { key: 'conformant', label: 'Conforme' },
  { key: 'partially_conformant', label: 'Partiellement conforme' },
  { key: 'non_conformant', label: 'Non conforme' },
]

export const conclusionLabel = (key: string | null | undefined): string | null => CONCLUSIONS.find((c) => c.key === key)?.label ?? null

export interface LevelCounts { c: number; lc: number; pc: number; nc: number; na: number }

export function countLevels(assessments: Pick<ControlAssessment, 'conformity_level'>[]): LevelCounts {
  const counts: LevelCounts = { c: 0, lc: 0, pc: 0, nc: 0, na: 0 }
  for (const { conformity_level: level } of assessments) if (level && level in counts) counts[level as keyof LevelCounts] += 1 // vérifié par « in »
  return counts
}

/** Proposition d'après les résultats, toujours modifiable. Seuils de la plateforme : 80 et 40. */
export function suggestConclusion(score: number | null, levels: LevelCounts): { key: ConclusionKey; reason: string } | null {
  if (score === null) return null
  const key = score >= 80 && levels.nc === 0 ? 'conformant' : score >= 40 ? 'partially_conformant' : 'non_conformant'
  const gaps = levels.nc === 0 ? 'aucun contrôle non conforme' : plural(levels.nc, 'contrôle non conforme', 'contrôles non conformes')
  return { key, reason: `${score} % de conformité et ${gaps}` }
}
