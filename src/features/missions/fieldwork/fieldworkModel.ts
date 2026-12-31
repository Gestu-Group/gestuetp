import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'
import type { AssessmentWithControl } from '../useAuditorAssessments'
import type { PriorityControl } from '../planning/programme/planningModel'
import { matches } from '../scoping/controls/controlIndex'
import type { AssessmentStatus } from '../../../types/database.types'

export type WorkStatus = 'todo' | 'waiting' | 'returned' | 'submitted' | 'approved'

export const STATUS_LABELS: Record<WorkStatus, string> = { todo: 'À évaluer', waiting: 'Attend le client', returned: 'Renvoyé', submitted: 'Soumis', approved: 'Validé' }

export interface WorkItem {
  controlId: string
  code: string
  name: string
  domainId: string
  domain: string
  /** Absente : contrôle sans auditeur, ou encore en cours chez un collègue. */
  assessment: AssessmentWithControl | null
  auditor: string | null
  mine: boolean
  status: WorkStatus
  /** Risque du cadrage relié à ce contrôle. */
  risk: PriorityControl | null
}

export const isEditable = (status: AssessmentStatus): boolean => status === 'draft' || status === 'rejected'

export function workStatus(status: AssessmentStatus | undefined, waiting: boolean): WorkStatus {
  if (status === 'approved') return 'approved'
  if (status === 'submitted' || status === 'in_review') return 'submitted'
  if (waiting) return 'waiting'
  return status === 'rejected' ? 'returned' : 'todo'
}

interface BuildArgs {
  domains: DomainWithControls[]
  assessments: AssessmentWithControl[]
  /** Auditeur de chaque contrôle confié. */
  holders: Map<string, { id: string; name: string }>
  risks: Map<string, PriorityControl>
  /** Contrôles qui attendent le client, y compris chez un collègue. */
  waiting: Set<string>
  excluded: Set<string>
  userId: string | undefined
  /** Le chef de mission et l'associé voient toute la mission, un auditeur seulement ses contrôles. */
  seesAll: boolean
}

export function buildWorkItems({ domains, assessments, holders, risks, waiting, excluded, userId, seesAll }: BuildArgs): WorkItem[] {
  const byControl = new Map(assessments.map((a) => [a.control_id, a]))
  return domains.flatMap((d) => d.controls.flatMap((c): WorkItem[] => {
    const assessment = byControl.get(c.id) ?? null
    const holder = holders.get(c.id)
    const mine = (assessment?.auditor_id ?? holder?.id) === userId
    if (excluded.has(c.id) || (!seesAll && !(mine && assessment))) return []
    return [{
      controlId: c.id, code: c.code, name: c.name, domainId: d.id, domain: d.name, assessment, mine,
      auditor: holder?.name ?? null, risk: risks.get(c.id) ?? null,
      status: workStatus(assessment?.status, waiting.has(c.id)),
    }]
  }))
}

export type WorkFilter = 'all' | 'mine' | 'todo' | 'priority' | 'waiting' | 'returned' | 'submitted' | 'approved'

const TESTS: Record<WorkFilter, (i: WorkItem) => boolean> = {
  all: () => true,
  mine: (i) => i.mine,
  todo: (i) => i.mine && (i.status === 'todo' || i.status === 'returned'),
  priority: (i) => i.risk !== null,
  waiting: (i) => i.status === 'waiting',
  returned: (i) => i.status === 'returned',
  submitted: (i) => i.status === 'submitted',
  approved: (i) => i.status === 'approved',
}

export function workFilters(items: WorkItem[], seesAll: boolean): { value: WorkFilter; label: string }[] {
  const labels: [WorkFilter, string][] = [
    ['all', seesAll ? 'Tous les contrôles' : 'Tous mes contrôles'],
    ...(seesAll ? [['mine', 'Mes contrôles'] satisfies [WorkFilter, string]] : []),
    ['todo', 'À faire'], ['priority', 'À examiner en premier'], ['waiting', 'En attente du client'],
    ['returned', 'Renvoyés'], ['submitted', 'Soumis'], ['approved', 'Validés'],
  ]
  return labels.map(([value, label]) => ({ value, label: `${label} (${items.filter(TESTS[value]).length})` }))
}

export const filterItems = (items: WorkItem[], filter: WorkFilter, search: string): WorkItem[] =>
  items.filter((i) => TESTS[filter](i) && (search.trim() === '' || matches(i, search)))

const LEVELS = ['critical', 'high', 'medium', 'low']

/** Prochain contrôle à évaluer : d'abord ceux à examiner en premier, du plus grave au moins grave, puis la suite de la liste. */
export function nextToEvaluate(items: WorkItem[], currentId: string | null): WorkItem | null {
  const at = items.findIndex((i) => i.controlId === currentId)
  const following = [...items.slice(at + 1), ...items.slice(0, Math.max(at, 0))].filter(TESTS.todo)
  const rank = (i: WorkItem): number => (i.risk ? LEVELS.indexOf(i.risk.level.value) : LEVELS.length)
  return following.reduce<WorkItem | null>((best, i) => (best === null || rank(i) < rank(best) ? i : best), null)
}

/** Un contrôle entre dans un lot s'il est à moi, encore modifiable et non relié à un risque (même règle côté serveur). */
export const isSelectable = (i: WorkItem): boolean => i.mine && i.assessment !== null && isEditable(i.assessment.status) && i.risk === null
