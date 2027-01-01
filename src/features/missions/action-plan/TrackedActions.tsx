import { useState } from 'react'
import { FilterBar } from '../../../components/filters/FilterBar'
import { useFilters, type FilterDef } from '../../../components/filters/useFilters'
import { useToast } from '../../../hooks/useToast'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import type { MissionDetail } from '../useMissionDetail'
import { actionTitle, byPriority, carGravity, coveredBy, GRAVITY_GROUPS, isClientLate, planViewOf, type PlanCounts, type PlanView } from './planModel'
import { ShowMore } from './ShowMore'
import { TrackedActionRow } from './TrackedActionRow'
import { informedText, usePlanServer } from './usePlanServer'

const FILTERS: FilterDef[] = [{ key: 'gravity', label: 'Gravité', type: 'select', options: GRAVITY_GROUPS.map((g) => ({ value: g.value, label: g.short })) }]
const fold = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

interface TrackedActionsProps {
  mission: MissionDetail
  cars: ActionPlanCAR[]
  counts: PlanCounts
  view: PlanView
  canDecide: boolean
  onView: (view: PlanView) => void
  onOpen: (id: string) => void
  onRefetch: () => void
}

/** Actions envoyées, rangées selon qui doit agir. Les retards et les majeures viennent en premier. */
export function TrackedActions({ mission, cars, counts, view, canDecide, onView, onOpen, onRefetch }: TrackedActionsProps): JSX.Element {
  const toast = useToast()
  const server = usePlanServer(mission.id)
  const [search, setSearch] = useState('')
  const filters = useFilters(FILTERS)
  const q = fold(search.trim())
  const shown = cars.filter((c) => planViewOf(c) === view && (!filters.values.gravity || carGravity(c) === filters.values.gravity)
    && (!q || fold(`${actionTitle(c)} ${c.code} ${coveredBy(c).map((f) => `${f.control_code} ${f.control_name} ${f.description}`).join(' ')}`).includes(q))).sort(byPriority)
  const late = shown.filter(isClientLate)
  const rest = shown.filter((c) => !isClientLate(c))

  const remind = async (car: ActionPlanCAR): Promise<void> => {
    const res = await server.remind(car.id)
    if (res.error) toast.info(res.error)
    else toast.success('Relance faite', { description: informedText(res.informed) })
    onRefetch()
  }
  const views: { key: PlanView; label: string; n: number; empty: string }[] = [
    { key: 'a-examiner', label: 'À examiner', n: counts.toExamine, empty: 'Aucune réponse ni preuve n’attend votre équipe.' },
    { key: 'client', label: 'Chez le client', n: counts.withClient, empty: 'Le client n’a plus rien à envoyer.' },
    { key: 'terminees', label: 'Terminées', n: counts.done, empty: 'Aucune action n’est encore terminée.' },
  ]
  const list = (title: string, rows: ActionPlanCAR[]): JSX.Element | null => rows.length === 0 ? null : (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>{title}</h2>
      <ShowMore key={`${view}-${title}`} items={rows}>{(car) => <TrackedActionRow key={car.id} car={car} canDecide={canDecide} busy={server.busy} onOpen={() => onOpen(car.id)} onRemind={() => void remind(car)} />}</ShowMore>
    </section>
  )

  return (
    <div id="plan-actions" tabIndex={-1} className="min-w-0 space-y-4 outline-none">
      <div role="group" aria-label="Actions à afficher" className="flex flex-wrap gap-2">
        {views.map((v) => (
          <button key={v.key} type="button" aria-pressed={view === v.key} onClick={() => onView(v.key)}
            className={`min-h-11 rounded-lg border px-4 text-[13px] font-semibold ${view === v.key ? 'border-forest-700 bg-forest-700 text-white' : 'border-gray-300 bg-white text-gray-800 hover:border-forest-700'}`}>{v.label} ({v.n})</button>
        ))}
      </div>
      {cars.length > 8 && <FilterBar defs={FILTERS} state={filters} search={{ value: search, onChange: setSearch, placeholder: 'Chercher une action ou un contrôle' }} />}
      {shown.length === 0 && <p className={`${CARD} text-center text-[13px] text-gray-700`}>{q || filters.activeCount > 0 ? 'Aucune action ne correspond à votre recherche.' : views.find((v) => v.key === view)?.empty}</p>}
      {view === 'client' ? <>{list('En retard', late)}{list('En cours', rest)}</> : list(views.find((v) => v.key === view)?.label ?? '', shown)}
    </div>
  )
}
