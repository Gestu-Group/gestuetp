import { longDate } from '../../frame/missionDates'
import type { EvidenceItem } from './useControlEvidence'

/** Où en est la demande d'une preuve encore absente. */
export function requestLabel(i: Pick<EvidenceItem, 'request_status' | 'requested_at'>): string {
  if (i.request_status === null) return 'Pas encore demandée au client.'
  if (i.request_status === 'declined_by_client') return 'Le client dit ne pas pouvoir la fournir. La réponse se donne dans le cadrage.'
  if (i.request_status === 'uploaded') return 'Le client l’a envoyée, mais le document n’est plus disponible.'
  return i.requested_at ? `Demandée au client le ${longDate(i.requested_at, false)}, pas encore reçue.` : 'Demandée au client, pas encore reçue.'
}
