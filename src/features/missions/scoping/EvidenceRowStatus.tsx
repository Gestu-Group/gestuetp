import { combinedStatus, dayLabel, isAwaited, isPast } from '../evidenceStatus'
import type { EvidenceRequestStatus, MissionEvidenceRequest } from '../../../types/database.types'

const LABELS: Record<EvidenceRequestStatus, { text: string; cls: string }> = {
  pending: { text: 'Demandé', cls: 'text-forest-700 bg-forest-100' },
  reissued: { text: 'Autre version attendue', cls: 'text-amber-800 bg-amber-50' },
  uploaded: { text: 'Reçu', cls: 'text-green-800 bg-green-50' },
  declined_by_client: { text: 'Déclaré indisponible', cls: 'text-amber-800 bg-amber-50' },
  accepted: { text: 'Absence acceptée', cls: 'text-gray-700 bg-gray-100' },
  escalated_to_finding: { text: 'Constat ouvert', cls: 'text-red-700 bg-red-50' },
}

interface Props {
  requests: MissionEvidenceRequest[]
  /** Absent quand la partie auditée n'a pas de portail. */
  onReissue?: () => void
}

/** Où en est un document demandé au client, avec sa date limite. */
export function EvidenceRowStatus({ requests, onReissue }: Props): JSX.Element {
  const status = combinedStatus(requests.map((r) => r.status))
  const due = requests.flatMap((r) => (isAwaited(r.status) && r.due_date ? [r.due_date] : [])).sort()[0]
  return (
    <span className="ml-auto flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-[12px]">
      {due && <span className={isPast(due) ? 'font-semibold text-red-700' : 'text-gray-600'}>{isPast(due) ? 'En retard, attendu' : 'Attendu'} avant le {dayLabel(due)}</span>}
      {status === 'uploaded' && onReissue && (
        <button type="button" onClick={onReissue} className="min-h-[24px] font-medium text-forest-700 underline hover:text-forest-900">Demander une autre version</button>
      )}
      <span className={`font-medium px-2 py-0.5 rounded-full ${LABELS[status].cls}`}>{LABELS[status].text}</span>
    </span>
  )
}
