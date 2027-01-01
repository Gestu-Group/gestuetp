import { EVIDENCE_GAP_REASONS, FINDING_PRIORITIES, NA_REASONS } from '../../../../lib/constants'
import type { AssessmentVersion, VersionFinding } from '../../../../types/database.types'
import { longDate } from '../../frame/missionDates'
import { findingType } from '../evaluate/answer'
import { CONFORMITY_LABELS } from '../findings/conformityRules'

export interface DiffPart { kind: 'same' | 'added' | 'removed'; text: string }
export interface FieldChange { label: string; before: string; after: string }
export interface FindingChange { id: string; state: 'added' | 'removed' | 'changed'; title: string; fields: FieldChange[] }
export interface VersionChanges {
  fields: FieldChange[]
  findings: FindingChange[]
  documents: { added: string[]; removed: string[] }
  empty: boolean
}

/** Au-delà, comparer mot à mot bloquerait la page : l'ancien et le nouveau texte sont montrés en entier. */
const MAX_CELLS = 1_000_000

const LEVELS: Record<string, string> = CONFORMITY_LABELS

/** Comparaison mot à mot : ce qui est gardé, retiré et ajouté, dans l'ordre de lecture. */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = before.split(/(\s+)/).filter(Boolean)
  const b = after.split(/(\s+)/).filter(Boolean)
  const parts: DiffPart[] = []
  const push = (kind: DiffPart['kind'], text: string): void => {
    const last = parts.at(-1)
    if (!text) return
    if (last?.kind === kind) last.text += text
    else parts.push({ kind, text })
  }
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let end = 0
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  push('same', a.slice(0, start).join(''))
  const x = a.slice(start, a.length - end)
  const y = b.slice(start, b.length - end)
  if (x.length * y.length > MAX_CELLS) {
    push('removed', x.join(''))
    push('added', y.join(''))
  } else {
    // Plus longue suite commune, lue depuis la fin.
    const width = y.length + 1
    const size = new Uint32Array((x.length + 1) * width)
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) {
      size[i * width + j] = x[i] === y[j] ? size[(i + 1) * width + j + 1] + 1 : Math.max(size[(i + 1) * width + j], size[i * width + j + 1])
    }
    let i = 0
    let j = 0
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { push('same', x[i]); i++; j++ }
      else if (i < x.length && (j === y.length || size[(i + 1) * width + j] >= size[i * width + j + 1])) push('removed', x[i++])
      else push('added', y[j++])
    }
  }
  push('same', a.slice(a.length - end).join(''))
  return parts
}

export const levelLabel = (level: string | null): string => (level ? LEVELS[level] ?? level : 'Aucune conclusion')

export function gapLabel(gap: AssessmentVersion['gap']): string {
  if (!gap) return ''
  const reason = EVIDENCE_GAP_REASONS.find((r) => r.value === gap.reason)?.label ?? ''
  return `${gap.names.join(', ')}. ${reason}${gap.details ? `. ${gap.details}` : ''}`
}

/** Tout ce qu'un constat contient, sous la forme lue par l'équipe. */
export function findingFields(f: VersionFinding): [string, string][] {
  return [
    ['Type', findingType(f.classification).label],
    ['Priorité', FINDING_PRIORITIES.find((p) => p.value === f.priority)?.label ?? ''],
    ['Constat', f.description ?? ''],
    ['Risque', f.risk ?? ''],
    ['Recommandation', f.recommendation ?? ''],
    ['Échéance proposée', f.proposed_deadline ? longDate(f.proposed_deadline) : ''],
    ['Preuve', f.proof ?? ''],
  ]
}

export function versionFields(v: AssessmentVersion): [string, string][] {
  return [
    ['Conclusion', levelLabel(v.conformity_level)],
    ['Pourquoi cette conclusion diffère des constats', v.override_reason ?? ''],
    ['Pourquoi le contrôle ne s’applique pas', [NA_REASONS.find((r) => r.value === v.na_reason)?.label, v.na_details].filter(Boolean).join('. ')],
    ['Observations', v.observations ?? ''],
    ['Notes sur les preuves', v.notes ?? ''],
    ['Soumis sans preuve attendue', gapLabel(v.gap)],
  ]
}

const changed = (before: [string, string][], after: [string, string][]): FieldChange[] =>
  after.flatMap(([label, value], i) => (before[i][1].trim() === value.trim() ? [] : [{ label, before: before[i][1], after: value }]))

export function compareVersions(before: AssessmentVersion, after: AssessmentVersion): VersionChanges {
  const old = new Map(before.findings.map((f) => [f.id, f]))
  const kept = new Set(after.findings.map((f) => f.id))
  const findings: FindingChange[] = [
    ...after.findings.flatMap((f, i): FindingChange[] => {
      const previous = old.get(f.id)
      if (!previous) return [{ id: f.id, state: 'added', title: `Constat ${i + 1}`, fields: findingFields(f).filter(([, v]) => v).map(([label, v]) => ({ label, before: '', after: v })) }]
      const fields = changed(findingFields(previous), findingFields(f))
      return fields.length > 0 ? [{ id: f.id, state: 'changed', title: `Constat ${i + 1}`, fields }] : []
    }),
    ...before.findings.filter((f) => !kept.has(f.id)).map((f): FindingChange => ({
      id: f.id, state: 'removed', title: 'Constat retiré', fields: findingFields(f).filter(([, v]) => v).map(([label, v]) => ({ label, before: v, after: '' })),
    })),
  ]
  const fields = changed(versionFields(before), versionFields(after))
  const documents = { added: after.documents.filter((d) => !before.documents.includes(d)), removed: before.documents.filter((d) => !after.documents.includes(d)) }
  return { fields, findings, documents, empty: fields.length + findings.length + documents.added.length + documents.removed.length === 0 }
}
