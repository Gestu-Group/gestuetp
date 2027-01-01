import type { AssessmentStatus, AssessmentEvidenceGap } from '../../../types/database.types'
import { isConformityCoherent } from '../fieldwork/findings/conformityRules'
import type { WorkItem } from '../fieldwork/fieldworkModel'
import type { ConformityLevel } from '../mission-constants'
import type { MissionDetail } from '../useMissionDetail'
import type { MissionUserRole } from '../useMissionUserRole'
import type { ReviewAssessment } from '../useReviewAssessments'

export type Reviewer = Pick<MissionUserRole, 'isLead' | 'isAssociate'>

/** Contrôle soumis, avec ses constats. `item.assessment` est la même évaluation. */
export interface ReviewEntry { item: WorkItem; assessment: ReviewAssessment }

/** Le chef de mission relit d'abord, puis l'associé. Plus aucune décision après la clôture. */
export function canDecide(status: AssessmentStatus, { isLead, isAssociate }: Reviewer, missionStatus: string): boolean {
  if (missionStatus === 'closure') return false
  return (isLead && status === 'submitted') || (isAssociate && status === 'in_review')
}

export const isGap = ({ assessment: a }: ReviewEntry): boolean =>
  !['c', 'lc', 'na'].includes(a.conformity_level ?? 'nc') || a.findings.some((f) => f.classification === 'major_nc' || f.classification === 'minor_nc')

/** L'associé a validé la version actuelle : une nouvelle soumission demande une nouvelle lecture. */
export function readByAssociate({ assessment: { status, validations } }: ReviewEntry): boolean {
  const at = (stage: string): string => validations.filter((v) => v.stage === stage && v.decision === 'approved').map((v) => v.created_at).sort().at(-1) ?? ''
  const read = at('associate_review')
  return status === 'approved' && read !== '' && read >= at('auditor_submitted')
}

type GroupKey = 'gaps' | 'priority' | 'lead' | 'other' | 'lead_gaps' | 'lead_rest' | 'associate' | 'returned' | 'done'

export interface ReviewGroup {
  key: GroupKey
  title: string
  hint?: string
  entries: ReviewEntry[]
  /** Contrôles déjà relus, pour les groupes de l'associé. */
  read?: number
}

export interface GroupContext { mission: Pick<MissionDetail, 'status' | 'lead_auditor_id'>; reviewer: Reviewer; leadName: string }

/** Ce que l'associé relit : même règle que needs_associate_review en base (00425). Chaque contrôle n'apparaît qu'une fois. */
export function associateGroups(entries: ReviewEntry[], { mission, leadName }: GroupContext): ReviewGroup[] {
  const pool = entries.filter((e) => e.assessment.status === 'in_review' || e.assessment.status === 'approved')
  const keyOf = (e: ReviewEntry): GroupKey | null =>
    isGap(e) ? 'gaps' : e.item.risk ? 'priority' : e.assessment.auditor_id === mission.lead_auditor_id ? 'lead' : e.assessment.status === 'in_review' || readByAssociate(e) ? 'other' : null
  const group = (key: GroupKey, title: string, hint?: string): ReviewGroup => {
    const mine = pool.filter((e) => keyOf(e) === key)
    return { key, title, hint, entries: mine, read: mine.filter(readByAssociate).length }
  }
  return [
    group('gaps', 'Écarts'),
    group('priority', 'À examiner en premier', 'Reliés à un risque, sans écart.'),
    group('lead', 'Évalués par le chef de mission', `${leadName} ne valide pas ses propres contrôles.`),
    group('other', 'Autres contrôles'),
  ]
}

/** Contrôles que le chef de mission a validés seul, sans relecture de l'associé. */
export function leadOnly(entries: ReviewEntry[], ctx: GroupContext): ReviewEntry[] {
  const read = new Set(associateGroups(entries, ctx).flatMap((g) => g.entries))
  return entries.filter((e) => e.assessment.status === 'approved' && !read.has(e))
}

export function reviewGroups(entries: ReviewEntry[], ctx: GroupContext): ReviewGroup[] {
  const { isLead, isAssociate } = ctx.reviewer
  const at = (status: AssessmentStatus): ReviewEntry[] => entries.filter((e) => e.assessment.status === status)
  const submitted = at('submitted')
  const urgent = submitted.filter((e) => isGap(e) || e.item.risk)
  const toLead: ReviewGroup[] = isLead
    ? [{ key: 'lead_gaps', title: 'Écarts et risques à valider', entries: urgent }, { key: 'lead_rest', title: 'Autres contrôles à valider', entries: submitted.filter((e) => !urgent.includes(e)) }]
    : [{ key: 'lead_rest', title: 'Attendent le chef de mission', entries: submitted }]
  const returned: ReviewGroup = { key: 'returned', title: 'En correction', entries: at('rejected') }
  const groups = isAssociate
    ? [...associateGroups(entries, ctx), ...toLead, returned, { key: 'done' as const, title: 'Validés par le chef de mission seul', entries: leadOnly(entries, ctx) }]
    : [...toLead, { key: 'associate' as const, title: 'À relire par l’associé', entries: at('in_review') }, returned, { key: 'done' as const, title: 'Validés', entries: at('approved') }]
  return groups.filter((g) => g.entries.length > 0)
}

export type PointKind = 'conclusion' | 'evidence'
export interface ReviewPoint { key: string; kind: PointKind; entry: ReviewEntry; gap?: AssessmentEvidenceGap }

export const POINT_LABELS: Record<PointKind, { one: string; many: string; detail: string }> = {
  conclusion: { one: 'conclusion s’écarte du constat', many: 'conclusions s’écartent du constat', detail: 'L’auditeur a donné une justification.' },
  evidence: { one: 'contrôle soumis sans une preuve attendue', many: 'contrôles soumis sans une preuve attendue', detail: 'L’auditeur a donné une raison.' },
}

/** Ce qui mérite un second regard avant la suite. Une nouvelle soumission fait réapparaître un point déjà vérifié. */
export function pointsToCheck(entries: ReviewEntry[], gaps: AssessmentEvidenceGap[]): ReviewPoint[] {
  const byId = new Map(gaps.map((g) => [g.assessment_id, g]))
  const point = (kind: PointKind, entry: ReviewEntry, gap?: AssessmentEvidenceGap): ReviewPoint => {
    const last = entry.assessment.validations.filter((v) => v.stage === 'auditor_submitted').map((v) => v.created_at).sort().at(-1) ?? ''
    return { key: `${kind}:${entry.assessment.id}:${last}`, kind, entry, gap }
  }
  const settled = entries.filter((e) => e.assessment.status !== 'rejected')
  return [
    // Cast : la base limite conformity_level à ces cinq valeurs.
    ...settled.filter((e) => !isConformityCoherent(e.assessment.conformity_level as ConformityLevel | null, e.assessment.findings)).map((e) => point('conclusion', e)),
    ...settled.flatMap((e) => { const gap = byId.get(e.assessment.id); return gap ? [point('evidence', e, gap)] : [] }),
  ]
}
