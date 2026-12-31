import { formatDate, type ClientObservation } from './clientResults'

/** Échanges sur ce résultat, du plus ancien au plus récent. */
export function ObservationHistory({ observations }: { observations: ClientObservation[] }): JSX.Element | null {
  if (observations.length === 0) return null
  return (
    <section className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      <h3 className="px-5 pt-5 text-[14px] font-bold text-gray-900">Votre échange avec l&apos;équipe</h3>
      <ol className="divide-y divide-gray-200">
        {observations.map((o) => (
          <li key={o.id} className="p-5 space-y-3 text-[14px]">
            <div>
              <p className="text-[12.5px] font-semibold text-gray-600">{o.kind === 'reserve' ? 'Réserve' : 'Demande de reconsidération'}{o.mine ? ' envoyée par vous' : o.author ? ` de ${o.author}` : ''}, le {formatDate(o.contested_at)}</p>
              <p className="text-gray-900 leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{o.reason}</p>
              {o.file_name && <p className="text-[12.5px] text-gray-600 [overflow-wrap:anywhere]">Document joint : {o.file_name}</p>}
            </div>
            {o.decision !== null && (
              <div className="border-l-2 border-forest-300 pl-3">
                <p className="text-[12.5px] font-semibold text-forest-700">{o.decision === 'changed' ? 'Observation retenue' : 'Conclusion maintenue'}{o.responder ? ` par ${o.responder}` : ''}{o.response_at ? `, le ${formatDate(o.response_at)}` : ''}</p>
                {o.response && <p className="text-gray-900 leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{o.response}</p>}
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
