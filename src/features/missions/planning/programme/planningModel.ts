import { MISSION_RISK_LEVELS } from '../../../../lib/constants'
import type { DomainWithControls } from '../../../frameworks/useFrameworkDetail'
import type { ControlInfo } from '../../scoping/controls/controlIndex'
import type { ScopingRisk } from '../../scoping/useScopingData'
import { canBeAssigned, type ControlAssignmentRow, type MissionDetail, type MissionMemberRow } from '../../useMissionDetail'

type RiskLevel = (typeof MISSION_RISK_LEVELS)[number]

export interface PriorityControl extends ControlInfo {
  level: RiskLevel
  /** Risques du cadrage reliés à ce contrôle. */
  risks: string[]
}

/** Contrôles reliés à un risque, du plus grave au moins grave. Le risque le plus élevé donne le niveau. */
export function priorityControls(risks: ScopingRisk[], index: Map<string, ControlInfo>): PriorityControl[] {
  const rank = (r: ScopingRisk): number => MISSION_RISK_LEVELS.findIndex((l) => l.value === r.risk_level)
  const found = new Map<string, { rank: number; risks: string[] }>()
  for (const risk of risks) {
    const at = rank(risk)
    if (at < 0) continue
    for (const id of risk.control_ids) {
      const seen = found.get(id)
      found.set(id, { rank: Math.min(at, seen?.rank ?? at), risks: [...(seen?.risks ?? []), risk.title] })
    }
  }
  // L'ordre du référentiel départage deux contrôles de même niveau. Un contrôle exclu n'est plus dans l'index.
  return [...index.values()]
    .flatMap((c) => { const f = found.get(c.id); return f ? [{ rank: f.rank, control: { ...c, level: MISSION_RISK_LEVELS[f.rank], risks: f.risks } }] : [] })
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.control)
}

export interface Assignee { id: string; name: string; load: number }

export const memberName = (m: Pick<MissionMemberRow, 'user'>): string => `${m.user.first_name} ${m.user.last_name}`

/** Personnes à qui confier un contrôle. L'associé relit : il n'en reçoit pas (même règle côté serveur). */
export function assignees(members: MissionMemberRow[], mission: Pick<MissionDetail, 'associate_id'>, holders: Map<string, string>): Assignee[] {
  const load = new Map<string, number>()
  for (const id of holders.values()) load.set(id, (load.get(id) ?? 0) + 1)
  return members
    .filter((m) => canBeAssigned(m) && m.user_id !== mission.associate_id)
    .map((m) => ({ id: m.user_id, name: memberName(m), load: load.get(m.user_id) ?? 0 }))
}

/** Auditeur de chaque contrôle audité. */
export const holdersOf = (assignments: ControlAssignmentRow[], index: Map<string, ControlInfo>): Map<string, string> =>
  new Map(assignments.filter((a) => index.has(a.control_id)).map((a) => [a.control_id, a.auditor_id]))

export interface Change { controlId: string; from: string | null; to: string }

/**
 * Répartition des contrôles sans auditeur, ou confiés à une personne qui ne peut plus les évaluer.
 * Un domaine reste chez la même personne tant qu'elle ne dépasse pas la charge moyenne.
 */
export function proposeAssignments(domains: DomainWithControls[], holders: Map<string, string>, people: Assignee[]): Change[] {
  if (people.length === 0) return []
  const known = new Set(people.map((p) => p.id))
  const load = new Map(people.map((p) => [p.id, p.load]))
  const loadOf = (id: string): number => load.get(id) ?? 0
  const total = domains.reduce((n, d) => n + d.controls.length, 0)
  const target = Math.ceil(total / people.length)
  const open = domains
    .map((d) => ({ controls: d.controls, todo: d.controls.filter((c) => !known.has(holders.get(c.id) ?? '')) }))
    .sort((a, b) => b.todo.length - a.todo.length)
  const changes: Change[] = []
  for (const { controls, todo } of open) {
    const here = new Map<string, number>()
    for (const c of controls) { const h = holders.get(c.id); if (h && known.has(h)) here.set(h, (here.get(h) ?? 0) + 1) }
    let current: string | null = null
    for (const c of todo) {
      if (current === null || loadOf(current) >= target) {
        const free = people.filter((p) => loadOf(p.id) < target)
        current = [...(free.length > 0 ? free : people)]
          .sort((a, b) => (here.get(b.id) ?? 0) - (here.get(a.id) ?? 0) || loadOf(a.id) - loadOf(b.id))[0].id
      }
      load.set(current, loadOf(current) + 1)
      changes.push({ controlId: c.id, from: holders.get(c.id) ?? null, to: current })
    }
  }
  return changes
}
