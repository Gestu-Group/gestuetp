import { useMemo, useState } from 'react'
import { FilterBar } from '../../../components/filters/FilterBar'
import { useFilters, type FilterDef } from '../../../components/filters/useFilters'
import { EmptyState } from '../../../components/ui/EmptyState'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { Pagination, pageSlice } from '../../../components/ui/Pagination'
import { useVocab } from '../../edition/useVocab'
import { HomeError, HomeWithoutMission } from '../home/HomeUnavailable'
import { MissingTasksNotice } from '../home/MissingTasksNotice'
import { useClientHome } from '../home/useClientHome'
import { ClientMissionCard } from './ClientMissionCard'

const PAGE_SIZE = 12
const STATE_FILTER: FilterDef = {
  key: 'state', label: 'État', type: 'select',
  options: [{ value: 'waiting', label: 'Action attendue' }, { value: 'open', label: 'En cours' }, { value: 'closed', label: 'Clôturées' }],
}

export function ClientMissionsPage(): JSX.Element {
  const { providerTerm } = useVocab()
  const { missions, tasks, failed, loading, error, refetch } = useClientHome()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const defs = useMemo((): FilterDef[] => {
    const cabinets = [...new Set(missions.map((m) => m.cabinet_name).filter((n): n is string => n !== null))]
    return cabinets.length > 1 ? [STATE_FILTER, { key: 'cabinet', label: 'Cabinet', type: 'select', options: cabinets.map((c) => ({ value: c, label: c })) }] : [STATE_FILTER]
  }, [missions])
  const filters = useFilters(defs)
  const { state, cabinet } = filters.values

  const waiting = useMemo(() => new Set(tasks.map((t) => t.missionId)), [tasks])
  const shown = useMemo(() => {
    const words = search.trim().toLocaleLowerCase('fr')
    return missions
      .filter((m) => (!words || `${m.name} ${m.framework_name ?? ''} ${m.cabinet_name ?? ''}`.toLocaleLowerCase('fr').includes(words))
        && (!cabinet || m.cabinet_name === cabinet)
        && (!state || (state === 'waiting' ? waiting.has(m.id) : (m.status === 'closure') === (state === 'closed'))))
      // Ce qui attend le client d'abord, les missions clôturées à la fin.
      .sort((a, b) => Number(waiting.has(b.id)) - Number(waiting.has(a.id)) || Number(a.status === 'closure') - Number(b.status === 'closure') || a.name.localeCompare(b.name, 'fr'))
  }, [missions, waiting, search, state, cabinet])
  const current = Math.min(page, Math.max(1, Math.ceil(shown.length / PAGE_SIZE)))

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight text-gray-900">Mes missions</h1>
      {error ? <HomeError onRetry={refetch} /> : loading ? <LoadingSpinner /> : missions.length === 0 ? <HomeWithoutMission provider={`votre ${providerTerm}`} /> : (
        <>
          {failed.length > 0 && <MissingTasksNotice failed={failed} onRetry={refetch} />}
          <FilterBar defs={defs} state={filters} search={{ value: search, onChange: setSearch, placeholder: 'Rechercher une mission' }} />
          {shown.length === 0 ? <EmptyState title="Aucune mission ne correspond" description="Modifiez la recherche ou retirez un filtre." /> : (
            <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {pageSlice(shown, current, PAGE_SIZE).map((m) => (
                <li key={m.id} className="min-w-0"><ClientMissionCard mission={m} waiting={waiting.has(m.id)} complete={failed.length === 0} /></li>
              ))}
            </ul>
          )}
          <Pagination total={shown.length} page={current} pageSize={PAGE_SIZE} onPage={setPage} />
        </>
      )}
    </div>
  )
}
