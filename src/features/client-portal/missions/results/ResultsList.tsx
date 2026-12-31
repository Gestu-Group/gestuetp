import { useMemo, useState } from 'react'
import { FilterBar } from '../../../../components/filters/FilterBar'
import { useFilters, type FilterDef } from '../../../../components/filters/useFilters'
import { CONFORMITY_LEVELS } from '../../../missions/mission-constants'
import { ResultRow } from './ResultRow'
import { inView, type ClientResult, type ResultsView } from './clientResults'

interface Props {
  results: ClientResult[]
  view: ResultsView
  onView: (view: ResultsView) => void
  onOpen: (id: string) => void
}

const VIEWS: { key: ResultsView; label: string; empty: string }[] = [
  { key: 'tous', label: 'Tous', empty: 'Aucun résultat.' },
  { key: 'ecarts', label: 'Écarts', empty: 'Aucun écart relevé.' },
  { key: 'observations', label: 'Vos observations', empty: 'Vous n\'avez envoyé aucune observation.' },
]

export function ResultsList({ results, view, onView, onOpen }: Props): JSX.Element {
  const [search, setSearch] = useState('')
  const defs = useMemo<FilterDef[]>(() => [
    { key: 'level', label: 'Niveau', type: 'select', options: CONFORMITY_LEVELS.map((l) => ({ value: l.key, label: l.label })) },
    { key: 'domain', label: 'Domaine', type: 'select', options: [...new Map(results.map((r) => [r.domainId, r.domainName]))].map(([value, label]) => ({ value, label })) },
  ], [results])
  const filters = useFilters(defs)
  const q = search.trim().toLowerCase()
  const shown = results.filter((r) => inView(r, view)
    && (!filters.values.level || r.level === filters.values.level)
    && (!filters.values.domain || r.domainId === filters.values.domain)
    && (!q || `${r.code} ${r.name}`.toLowerCase().includes(q)))

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Résultats à afficher" className="flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <button key={v.key} type="button" aria-pressed={view === v.key} onClick={() => onView(v.key)}
            className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold border transition-colors ${view === v.key ? 'bg-forest-700 text-white border-forest-700' : 'bg-white text-gray-600 border-gray-300 hover:border-forest-700'}`}>
            {v.label} ({results.filter((r) => inView(r, v.key)).length})
          </button>
        ))}
      </div>
      <FilterBar defs={defs} state={filters} search={{ value: search, onChange: setSearch, placeholder: 'Rechercher un code ou un nom' }} />
      {shown.length === 0
        ? <p className="bg-white border border-gray-200 rounded-xl p-8 text-center text-[13.5px] text-gray-600">{q || filters.activeCount > 0 ? 'Aucun résultat ne correspond à votre recherche.' : VIEWS.find((v) => v.key === view)?.empty}</p>
        : <ul className="bg-white border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100">{shown.map((r) => <ResultRow key={r.id} result={r} onOpen={onOpen} />)}</ul>}
    </div>
  )
}
