import { Link } from 'react-router-dom'

export interface SearchRow { key: string; group: string; label: string; detail?: string; to: string }

export const optionId = (key: string): string => `hub-option-${key.replace(/[^\w-]/g, '')}`

interface HubSearchPanelProps {
  query: string
  rows: SearchRow[]
  current: number
  loading: boolean
  error: boolean
  onRetry: () => void
  onHover: (index: number) => void
}

export function HubSearchPanel({ query, rows, current, loading, error, onRetry, onHover }: HubSearchPanelProps): JSX.Element {
  const groups = [...new Set(rows.map((r) => r.group))]
  return (
    <div className="absolute inset-x-0 top-[calc(100%+8px)] z-20 max-h-[min(420px,60vh)] overflow-y-auto rounded-xl border border-gray-200 bg-white pb-2 shadow-xl">
      <div id="hub-resultats" role="listbox" aria-label="Résultats">
        {groups.map((group) => (
          <div key={group} role="group" aria-label={group}>
            <p aria-hidden="true" className="px-4 pb-1 pt-2.5 text-[12px] font-semibold leading-4 text-gray-600">{group}</p>
            {rows.map((r, i) => r.group === group && (
              <Link
                key={r.key}
                id={optionId(r.key)}
                to={r.to}
                role="option"
                tabIndex={-1}
                aria-selected={i === current}
                onMouseEnter={() => onHover(i)}
                className={`flex min-h-12 items-center gap-3 px-4 py-1.5 ${i === current ? 'bg-forest-50 shadow-[inset_3px_0_0_var(--color-forest-700)]' : ''}`}
              >
                <span className="min-w-0 flex-1 text-[14px] font-medium leading-5 text-gray-900 [overflow-wrap:anywhere]">{r.label}</span>
                {r.detail && <span className="max-w-[45%] shrink-0 truncate text-[13px] leading-[18px] text-gray-600">{r.detail}</span>}
              </Link>
            ))}
          </div>
        ))}
      </div>
      <Status query={query} empty={rows.length === 0} loading={loading} error={error} onRetry={onRetry} />
    </div>
  )
}

function Status({ query, empty, loading, error, onRetry }: { query: string; empty: boolean; loading: boolean; error: boolean; onRetry: () => void }): JSX.Element {
  return (
    <div role="status" className="text-[14px] leading-5 text-gray-700">
      {loading && <p className="px-4 pb-1 pt-3">Recherche en cours</p>}
      {!loading && error && (
        <div className="flex flex-wrap items-center gap-x-3 px-4 pt-2">
          <p>La recherche n&apos;a pas abouti. Vérifiez votre accès à Internet.</p>
          <button type="button" onClick={onRetry} className="min-h-11 font-semibold text-forest-700 hover:text-forest-900">Réessayer</button>
        </div>
      )}
      {!loading && !error && empty && (
        <div className="px-4 pb-1 pt-4">
          <p className="font-semibold text-gray-900 [overflow-wrap:anywhere]">Aucun résultat pour «&nbsp;{query}&nbsp;»</p>
          <p className="mt-1">Vérifiez l&apos;orthographe ou essayez un autre mot du nom.</p>
        </div>
      )}
    </div>
  )
}
