import type { EvidenceByControl } from '../../useEvidenceCatalog'
import type { EvidenceRequestStatus, MissionEvidenceRequest } from '../../../../types/database.types'
import { combinedStatus, isAwaited, isPast } from '../../evidenceStatus'
import { plain } from '../controls/controlIndex'

/** Un même document sert souvent à plusieurs contrôles : une seule ligne le représente. */
export interface CatalogDocument {
  ids: string[]
  name: string
  description: string | null
  isRequired: boolean
  controls: string[]
  /** Domaine du premier contrôle concerné. */
  domain: string
}

export function groupDocuments(items: EvidenceByControl[]): CatalogDocument[] {
  const byName = new Map<string, CatalogDocument>()
  for (const { control, domainName, evidences } of items) {
    for (const e of evidences) {
      const known = byName.get(e.name)
      if (!known) byName.set(e.name, { ids: [e.id], name: e.name, description: e.description, isRequired: e.is_required, controls: [control.code], domain: domainName })
      else {
        known.ids.push(e.id)
        known.isRequired ||= e.is_required
        if (!known.controls.includes(control.code)) known.controls.push(control.code)
      }
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

export const matchesDocument = (d: CatalogDocument, query: string): boolean =>
  plain(`${d.name} ${d.description ?? ''} ${d.controls.join(' ')}`).includes(plain(query.trim()))

export interface RequestedDocument { key: string; name: string; requests: MissionEvidenceRequest[] }

const ORDER: EvidenceRequestStatus[] = ['declined_by_client', 'reissued', 'pending', 'escalated_to_finding', 'accepted', 'uploaded']
const late = (d: RequestedDocument): boolean => d.requests.some((r) => isAwaited(r.status) && isPast(r.due_date))
const rank = (d: RequestedDocument): number => (late(d) ? -1 : ORDER.indexOf(combinedStatus(d.requests.map((r) => r.status))))

/** Documents demandés, les retards et les réponses à traiter en premier. */
export function requestedDocuments(requests: MissionEvidenceRequest[], catalog: CatalogDocument[]): RequestedDocument[] {
  const nameOf = new Map(catalog.flatMap((d) => d.ids.map((id) => [id, d.name] as const)))
  const groups = new Map<string, RequestedDocument>()
  for (const r of requests) {
    const name = nameOf.get(r.evidence_catalog_id)
    const key = name ?? r.id
    const group = groups.get(key)
    if (group) group.requests.push(r)
    else groups.set(key, { key, name: name ?? 'Document retiré du référentiel', requests: [r] })
  }
  return [...groups.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'fr'))
}
