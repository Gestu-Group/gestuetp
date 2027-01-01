import type { AssessmentFinding, FindingTemplate } from '../../../../types/database.types'
import { FINDING_TYPES } from '../../../../lib/constants'
import type { ConformityLevel } from '../../mission-constants'
import { deriveSuggestedConformity } from '../findings/conformityRules'

/** Ce que l'auditeur a répondu à « Qu'avez-vous constaté ? », déduit de ce qui est enregistré. */
export type AnswerKind = 'none' | 'nothing' | 'na' | 'findings'

export function answerKind(level: string | null, findings: number): AnswerKind {
  if (findings > 0) return 'findings'
  return level === 'c' ? 'nothing' : level === 'na' ? 'na' : 'none'
}

type Typed = Pick<AssessmentFinding, 'classification'>
export const deducedLevel = (findings: Typed[]): ConformityLevel | null => (findings.length > 0 ? deriveSuggestedConformity(findings as AssessmentFinding[]) : null)

/** Conclusion après un changement de constats : elle suit la déduction, sauf si l'auditeur en a choisi une autre. */
export function levelAfter(current: string | null, before: Typed[], after: Typed[]): string | null {
  if (after.length === 0) return null
  const chosen = before.length > 0 && current !== null && current !== deducedLevel(before)
  return chosen ? current : deducedLevel(after)
}

export const findingType = (value: string): (typeof FINDING_TYPES)[number] => FINDING_TYPES.find((t) => t.value === value) ?? FINDING_TYPES[0]

/** Constats proposés, sans doublon de texte. */
export const uniqueTemplates = (templates: FindingTemplate[]): FindingTemplate[] =>
  [...new Map(templates.map((t) => [t.description.trim(), t])).values()]

/** Risques et recommandations proposés : ceux du constat choisi, sinon ceux des constats de même type. */
export function proposalsFor(templates: FindingTemplate[], origin: string | null, finding: Pick<AssessmentFinding, 'description' | 'classification'>): { risks: string[]; recommendations: string[] } {
  const same = templates.filter((t) => t.description.trim() === finding.description.trim())
  const from = same.length > 0 ? same : templates.filter((t) => t.id === origin)
  const used = from.length > 0 ? from : finding.description.trim() ? templates.filter((t) => t.classification === finding.classification) : []
  const pick = (key: 'risks' | 'recommendations'): string[] => [...new Set(used.flatMap((t) => t[key] ?? []).map((x) => x.trim()).filter(Boolean))]
  return { risks: pick('risks'), recommendations: pick('recommendations') }
}

/** Ce qui manque à un constat pour être soumis (même règle côté serveur). */
export function findingGaps(f: Pick<AssessmentFinding, 'classification' | 'description' | 'recommendation' | 'priority'>): string[] {
  const nc = f.classification === 'major_nc' || f.classification === 'minor_nc'
  return [
    ...(f.description.trim() ? [] : ['le constat']),
    ...(nc && !f.recommendation?.trim() ? ['la recommandation'] : []),
    ...(nc && !f.priority ? ['la priorité'] : []),
  ]
}

export type Answer = { kind: 'nothing' } | { kind: 'na' } | { kind: 'other' } | { kind: 'template'; template: FindingTemplate }

/** Les réponses, dans l'ordre affiché : le chiffre au clavier suit cet ordre. */
export const answersFor = (templates: FindingTemplate[]): Answer[] => [
  { kind: 'nothing' },
  ...uniqueTemplates(templates).map((template): Answer => ({ kind: 'template', template })),
  { kind: 'other' },
  { kind: 'na' },
]
