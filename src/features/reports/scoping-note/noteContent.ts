import { SCOPE_REASONS } from '../../../lib/constants'
import { plural } from '../../../lib/plural'
import type { MissionScopingNote, ScopingNoteContent } from '../../../types/database.types'
import { periodLabel } from '../../missions/frame/missionDates'

export interface NoteRow { label: string; lines: string[] }

export const reasonLabel = (reason: string | null): string | null => SCOPE_REASONS.find((r) => r.value === reason)?.label ?? null

export const linesOf = (text: string | null): string[] => (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean)

export const roleLabel = (c: ScopingNoteContent, role: string): string =>
  role === 'lead_auditor' ? c.lead_label : role === 'associate' ? c.associate_label : 'Auditeur'

export const includedControls = (c: ScopingNoteContent): number => c.domains.reduce((n, d) => n + d.included, 0)

const dated = (start: string | null, end: string | null): string[] => {
  const label = periodLabel(start, end)
  return label ? [label] : []
}

/** Rubriques de la note, dans l'ordre de lecture. Une rubrique vide n'apparaît pas. */
export function noteRows(c: ScopingNoteContent): NoteRow[] {
  const reason = reasonLabel(c.reason)
  return [
    { label: 'Raison de l’audit', lines: reason ? [reason] : [] },
    { label: 'Objectifs', lines: linesOf(c.objectives) },
    { label: 'Critères', lines: linesOf(c.criteria) },
    { label: 'Entités', lines: c.entities },
    { label: 'Sites', lines: c.sites },
    { label: 'Systèmes', lines: c.systems },
    { label: 'Période auditée', lines: dated(c.period_start, c.period_end) },
    { label: 'Contrôles', lines: c.domains.length > 0 ? [`${plural(includedControls(c), 'contrôle audité', 'contrôles audités')} du référentiel ${c.framework}`] : [] },
    { label: 'Ce qui n’est pas audité', lines: [...linesOf(c.out_of_scope), ...c.exclusions.map((e) => `${e.name} (${e.code}) : ${e.reason}`)] },
    { label: 'Calendrier', lines: dated(c.start_date, c.end_date) },
    { label: 'Équipe d’audit', lines: c.team.map((p) => `${p.name}, ${roleLabel(c, p.role)}`) },
    { label: 'Vos interlocuteurs', lines: c.contacts.map((p) => (p.job ? `${p.name}, ${p.job}` : p.name)) },
    { label: 'Ce que vous vous engagez à fournir', lines: linesOf(c.commitments) },
    { label: 'Limites de l’audit', lines: linesOf(c.limits) },
    // Rubriques propres au cabinet.
    ...(c.template?.sections ?? []).filter((s) => s.kind === 'custom' && s.visible).map((s) => ({ label: s.title ?? 'Autres précisions', lines: linesOf(s.body ?? null) })),
  ].filter((r) => r.lines.length > 0)
}

/** Accord ou réponse à faire figurer sur la note remise. */
export type NoteAgreement = Pick<MissionScopingNote, 'version' | 'shared_at' | 'approval_requested' | 'response' | 'response_text' | 'responded_at'> & { responder: string | null }

const COMPARED = ['mission', 'framework', 'start_date', 'end_date', 'reason', 'objectives', 'criteria', 'entities', 'sites', 'systems', 'period_start', 'period_end', 'out_of_scope', 'domains', 'exclusions', 'team', 'contacts'] as const

/** Le cadrage a changé depuis la version partagée. */
export const contentChanged = (shared: ScopingNoteContent, current: ScopingNoteContent): boolean =>
  COMPARED.some((k) => JSON.stringify(shared[k]) !== JSON.stringify(current[k]))
