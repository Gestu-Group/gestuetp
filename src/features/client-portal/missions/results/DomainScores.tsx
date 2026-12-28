import { domainScores, plural, scoreBand, type ClientResult } from './clientResults'

/** Score par domaine du référentiel, avec les mêmes seuils que le score global. */
export function DomainScores({ results }: { results: ClientResult[] }): JSX.Element {
  return (
    <section className="bg-white border border-gray-200 rounded-xl p-5">
      <h3 className="text-[14px] font-bold text-gray-900">Conformité par domaine</h3>
      <ul className="mt-3 grid grid-cols-1 xl:grid-cols-2 gap-x-8 gap-y-3.5">
        {domainScores(results).map((d) => {
          const band = d.score === null ? null : scoreBand(d.score)
          return (
            <li key={d.id}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13.5px] text-gray-900 break-words min-w-0">{d.name}</span>
                <span className="text-[13px] font-semibold shrink-0" style={{ color: band?.text ?? '#4B5563' }}>
                  {band ? `${d.score} %, ${band.label.toLowerCase()}` : 'Non noté'}
                </span>
              </div>
              <div className="h-2 rounded-full bg-gray-100 overflow-hidden mt-1" aria-hidden="true">
                <div className="h-full" style={{ width: `${d.score ?? 0}%`, background: band?.bar }} />
              </div>
              <p className="text-[12.5px] text-gray-600 mt-0.5">{plural(d.count, 'résultat', 'résultats')}</p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
