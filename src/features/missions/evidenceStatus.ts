import type { EvidenceRequestStatus } from '../../types/database.types'

/** Le statut d'une demande de document est tenu par la base (migration 00409). */

/** Un même document peut couvrir plusieurs demandes : on montre celle qui demande le plus d'attention. */
const ORDER: EvidenceRequestStatus[] = ['reissued', 'declined_by_client', 'pending', 'escalated_to_finding', 'accepted', 'uploaded']

export function combinedStatus(statuses: EvidenceRequestStatus[]): EvidenceRequestStatus {
  return ORDER.find((s) => statuses.includes(s)) ?? 'pending'
}

/** Le client doit encore envoyer un document. */
export const isAwaited = (status: EvidenceRequestStatus): boolean => status === 'pending' || status === 'reissued'

/** Jour local au format AAAA-MM-JJ. */
function localDay(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** La date limite est dépassée. */
export const isPast = (day: string | null | undefined): boolean => Boolean(day) && String(day).slice(0, 10) < localDay()

export function dayLabel(day: string): string {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** Le client répond au questionnaire jusqu'au début de la revue interne (même règle en base, migration 00409). */
export const canAnswerQuestionnaire = (missionStatus: string): boolean =>
  ['initialization', 'scoping', 'planning', 'fieldwork'].includes(missionStatus)
