import { combinedStatus, isAwaited } from '../../../missions/evidenceStatus'
import type { EvidenceDeclineReason, EvidenceRequestStatus } from '../../../../types/database.types'

export interface RequestRow {
  id: string
  status: EvidenceRequestStatus
  due_date: string | null
  decline_reason: EvidenceDeclineReason | null
  decline_justification: string | null
  declined_at: string | null
  auditor_response: string | null
  auditor_decided_at: string | null
  evidence_catalog: { name: string; description: string | null; is_required: boolean; control_id: string; evidence_item_id: string | null } | null
}

export interface FileRow {
  id: string
  file_name: string
  file_path: string
  description: string | null
  evidence_item_id: string | null
  evidence_request_id: string | null
  created_at: string
}

/** Un document demandé. Plusieurs contrôles peuvent demander le même : une seule ligne pour le client. */
export interface RequestedDocument {
  name: string
  description: string | null
  isRequired: boolean
  /** Nombre de points de contrôle que ce document sert à vérifier. */
  controls: number
  status: EvidenceRequestStatus
  /** Du plus récent au plus ancien. */
  files: FileRow[]
  /** Demande à laquelle répond un dépôt : en priorité celle qui attend une autre version. */
  targetId: string
  awaitedIds: string[]
  declinedIds: string[]
  dueDate: string | null
  declineReason: EvidenceDeclineReason | null
  declineJustification: string | null
  declinedAt: string | null
  auditorResponse: string | null
}

const latest = (rows: RequestRow[], key: 'declined_at' | 'auditor_decided_at'): RequestRow | undefined =>
  rows.filter((r) => r[key]).sort((a, b) => String(b[key]).localeCompare(String(a[key])))[0]

function toDocument(name: string, rows: RequestRow[], files: FileRow[]): RequestedDocument {
  const awaited = rows.filter((r) => isAwaited(r.status))
  const items = new Set(rows.map((r) => r.evidence_catalog?.evidence_item_id).filter(Boolean))
  const ids = new Set(rows.map((r) => r.id))
  const declined = latest(rows, 'declined_at')
  const target = awaited.find((r) => r.status === 'reissued') ?? awaited[0] ?? rows.find((r) => r.status === 'uploaded') ?? rows[0]
  return {
    name,
    description: rows[0].evidence_catalog?.description ?? null,
    isRequired: rows.some((r) => r.evidence_catalog?.is_required),
    controls: new Set(rows.map((r) => r.evidence_catalog?.control_id)).size,
    status: combinedStatus(rows.map((r) => r.status)),
    files: files.filter((f) => (f.evidence_request_id && ids.has(f.evidence_request_id))
      || (f.evidence_item_id && items.has(f.evidence_item_id)) || f.description?.includes(`[EVIDENCE:${name}]`)),
    targetId: target.id,
    awaitedIds: awaited.map((r) => r.id),
    declinedIds: rows.filter((r) => r.status === 'declined_by_client').map((r) => r.id),
    dueDate: awaited.map((r) => r.due_date).filter((d): d is string => d !== null).sort()[0] ?? null,
    declineReason: declined?.decline_reason ?? null,
    declineJustification: declined?.decline_justification ?? null,
    declinedAt: declined?.declined_at ?? null,
    auditorResponse: latest(rows, 'auditor_decided_at')?.auditor_response ?? null,
  }
}

/** Demandé à nouveau d'abord, puis la date limite la plus proche, puis les documents obligatoires. */
function byUrgency(a: RequestedDocument, b: RequestedDocument): number {
  return Number(b.status === 'reissued') - Number(a.status === 'reissued')
    || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
    || Number(b.isRequired) - Number(a.isRequired)
    || a.name.localeCompare(b.name, 'fr')
}

export interface DocumentGroups {
  toProvide: RequestedDocument[]
  sent: RequestedDocument[]
  /** Déclarés indisponibles, avec ou sans décision de l'équipe. */
  unavailable: RequestedDocument[]
  /** Déposés par le client sans répondre à une demande. */
  loose: FileRow[]
}

/** Un fichier peut répondre à plusieurs demandes : une seule ligne par emplacement. */
export const uniqueFiles = (files: FileRow[]): FileRow[] =>
  files.filter((f, i) => files.findIndex((x) => x.file_path === f.file_path) === i)

/** `files` : du plus récent au plus ancien. */
export function groupDocuments(rows: RequestRow[], files: FileRow[], missionId: string): DocumentGroups {
  const byName = new Map<string, RequestRow[]>()
  for (const row of rows) {
    if (row.evidence_catalog) byName.set(row.evidence_catalog.name, [...(byName.get(row.evidence_catalog.name) ?? []), row])
  }
  const all = [...byName].map(([name, group]) => toDocument(name, group, files)).sort(byUrgency)
  // Par emplacement : un fichier rattaché après coup a deux fiches.
  const attached = new Set(all.flatMap((d) => d.files.map((f) => f.file_path)))
  return {
    toProvide: all.filter((d) => d.awaitedIds.length > 0),
    sent: all.filter((d) => d.awaitedIds.length === 0 && d.status === 'uploaded'),
    unavailable: all.filter((d) => d.awaitedIds.length === 0 && d.status !== 'uploaded'),
    loose: uniqueFiles(files).filter((f) => !attached.has(f.file_path) && f.file_path.startsWith(`missions/${missionId}/client/`)),
  }
}
