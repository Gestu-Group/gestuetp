import { useState } from 'react'
import { FilterBar } from '../../../../components/filters/FilterBar'
import { useFilters, type FilterDef } from '../../../../components/filters/useFilters'
import { getEffectiveClassification, type ActionPlanCAR } from '../../../reports/generateActionPlanXLSX'
import { ActionRow } from './ActionRow'
import { actionRequest, actionTitle, byUrgency, CLASSIFICATIONS, viewOf, type countPlan, type PlanView } from './clientPlan'

const FILTERS: FilterDef[] = [{ key: 'classification', label: 'Type', type: 'select', options: CLASSIFICATIONS }]

const VIEWS: { key: PlanView; label: string; empty: string }[] = [
  { key: 'a-repondre', label: 'À répondre', empty: 'Aucune action n\'attend votre réponse.' },
  { key: 'a-realiser', label: 'À réaliser', empty: 'Aucune action n\'est à réaliser. Une action arrive ici quand l\'équipe d\'audit a accepté votre réponse.' },
  { key: 'en-examen', label: 'En cours d\'examen', empty: 'Aucun envoi n\'est en cours d\'examen.' },
  { key: 'terminees', label: 'Terminées', empty: 'Aucune action n\'est encore terminée.' },
]

interface Props {
  cars: ActionPlanCAR[]
  counts: ReturnType<typeof countPlan>
  view: PlanView
  canContribute: boolean
  onView: (view: PlanView) => void
  onOpen: (id: string) => void
}

export function ActionsList({ cars, counts, view, canContribute, onView, onOpen }: Props): JSX.Element {
  const [search, setSearch] = useState('')
  const filters = useFilters(FILTERS)
  const q = search.trim().toLowerCase()
  const shown = cars.filter((c) => viewOf(c) === view
    && (!filters.values.classification || getEffectiveClassification(c) === filters.values.classification)
    && (!q || `${c.code} ${c.control_code ?? ''} ${c.control_name ?? ''} ${actionTitle(c)} ${actionRequest(c)}`.toLowerCase().includes(q))).sort(byUrgency)

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Actions à afficher" className="flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <button key={v.key} type="button" aria-pressed={view === v.key} onClick={() => onView(v.key)}
            className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold border transition-colors ${view === v.key ? 'bg-forest-700 text-white border-forest-700' : 'bg-white text-gray-600 border-gray-300 hover:border-forest-700'}`}>
            {v.label} ({counts[v.key]})
          </button>
        ))}
      </div>
      <FilterBar defs={FILTERS} state={filters} search={{ value: search, onChange: setSearch, placeholder: 'Rechercher un code ou un texte' }} />
      {shown.length === 0 ? (
        <p className="bg-white border border-gray-200 rounded-xl p-8 text-center text-[13.5px] text-gray-600">
          {q || filters.activeCount > 0 ? 'Aucune action ne correspond à votre recherche.' : VIEWS.find((v) => v.key === view)?.empty}
        </p>
      ) : (
        <ul className="bg-white border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100">
          {shown.map((car) => <ActionRow key={car.id} car={car} canContribute={canContribute} onOpen={onOpen} />)}
        </ul>
      )}
    </div>
  )
}
