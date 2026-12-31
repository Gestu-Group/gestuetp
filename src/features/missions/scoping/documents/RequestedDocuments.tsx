import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { EvidenceRowStatus } from '../EvidenceRowStatus'
import { RemindButton } from '../RemindButton'
import type { RequestedDocument } from './documentCatalog'

interface RequestedDocumentsProps {
  documents: RequestedDocument[]
  received: number
  total: number
  /** Le client doit encore envoyer au moins un document. */
  awaited: boolean
  showPortal: boolean
  onReissue: (document: RequestedDocument) => void
  onRemind: () => Promise<void>
}

export function RequestedDocuments({ documents, received, total, awaited, showPortal, onReissue, onRemind }: RequestedDocumentsProps): JSX.Element {
  return (
    <section className={CARD}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={CARD_TITLE}>Documents demandés</h2>
        {total > 0 && <span className="shrink-0 text-[13px] text-gray-700">{received} {received > 1 ? 'reçus' : 'reçu'} sur {total}</span>}
      </div>
      {documents.length === 0 ? <p className="mt-2 text-[13px] text-gray-700">Aucune demande pour le moment. Choisissez les premiers documents ci-dessous.</p> : (
        <ul className="mt-2 divide-y divide-gray-200">
          {documents.map((d) => (
            <li key={d.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
              <p className="min-w-0 flex-1 basis-48 text-[13px] font-semibold text-gray-900 [overflow-wrap:anywhere]">{d.name}</p>
              <EvidenceRowStatus requests={d.requests} onReissue={showPortal ? () => onReissue(d) : undefined} />
            </li>
          ))}
        </ul>
      )}
      {showPortal && awaited && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-gray-100 p-3 text-[13px] text-gray-700">
          <p className="min-w-0 flex-1 basis-48">Le client doit encore envoyer des documents.</p>
          <RemindButton onRemind={onRemind} />
        </div>
      )}
    </section>
  )
}
