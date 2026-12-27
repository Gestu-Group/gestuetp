/** Choix des relances de preuves : aucun accès à la base, pour rester vérifiable isolément. */
import type { Palier } from '../_shared/email-templates/reminder.ts'

export interface EvidenceRequest {
  id: string
  mission_id: string
  status: string
  due_date: string | null
  created_at: string
  auditor_decided_at: string | null
  evidence_catalog: { name: string; control: { code: string } | null } | null
  mission: { name: string; client_id: string | null; cabinet_id: string; client: { name: string } | null }
}

export interface DueReminder {
  request: EvidenceRequest
  palier: Palier
  ageDays: number
  /** Change avec l'échéance ou une nouvelle demande : les rappels repartent alors de zéro. */
  logType: string
}

const DAY = 86_400_000
const RANK: Record<Palier, number> = { j3: 0, j7: 1, j14: 2 }

/** Échéance, à défaut date de la demande ; une demande renvoyée par l'auditeur repart de ce jour. */
function referenceDay(r: EvidenceRequest): string {
  const base = (r.due_date ?? r.created_at).slice(0, 10)
  const reissued = r.status === 'reissued' ? r.auditor_decided_at?.slice(0, 10) : undefined
  return reissued && reissued > base ? reissued : base
}

export function dueReminder(request: EvidenceRequest, now: Date): DueReminder | null {
  const day = referenceDay(request)
  const ageDays = Math.floor((Date.parse(now.toISOString().slice(0, 10)) - Date.parse(day)) / DAY)
  if (ageDays < 3) return null
  const palier: Palier = ageDays >= 14 ? 'j14' : ageDays >= 7 ? 'j7' : 'j3'
  return { request, palier, ageDays, logType: `reminder_${palier}_${day}` }
}

/** Le palier le plus avancé donne le ton du message commun. */
export function highestPalier(items: DueReminder[]): Palier {
  return items.reduce<Palier>((top, i) => (RANK[i.palier] > RANK[top] ? i.palier : top), 'j3')
}
