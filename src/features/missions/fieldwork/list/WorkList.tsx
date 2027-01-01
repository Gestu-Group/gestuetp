import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { filterItems, isEditable, isSelectable, workFilters, type WorkFilter, type WorkItem } from '../fieldworkModel'
import { INPUT, LABEL } from '../../scoping/formStyles'
import { DomainRows } from './DomainRows'
import { ListLegend } from './StatusIcon'

interface WorkListProps {
  items: WorkItem[]
  seesAll: boolean
  currentId: string | null
  selected: Set<string>
  onOpen: (controlId: string) => void
  onSelect: (controlIds: string[], on: boolean) => void
}

/** Un seul filtre, propre à cette liste : un menu suffit, sans la barre de filtres des grandes listes. */
export function WorkList({ items, seesAll, currentId, selected, onOpen, onSelect }: WorkListProps): JSX.Element {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<WorkFilter>('all')
  const shown = useMemo(() => filterItems(items, filter, search), [items, filter, search])
  const domains = [...new Map(items.map((i) => [i.domainId, i.domain]))]
  const searching = search.trim() !== '' || filter !== 'all'

  return (
    <div className="flex flex-col gap-3 xl:h-full">
      <div className="relative">
        <Search size={17} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
        <input type="search" aria-label="Chercher un contrôle" placeholder="Chercher un contrôle" value={search} onChange={(e) => setSearch(e.target.value)}
          className="block min-h-11 w-full rounded-lg border border-gray-400 bg-white pl-10 pr-3 text-sm text-gray-900 placeholder:text-gray-600" />
      </div>
      <label className={LABEL}>Afficher
        <select value={filter} onChange={(e) => { const v = workFilters(items, seesAll).find((f) => f.value === e.target.value); if (v) setFilter(v.value) }} className={`${INPUT} font-normal`}>
          {workFilters(items, seesAll).map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
      </label>
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white xl:min-h-0 xl:flex-1 xl:overflow-y-auto">
        {shown.length === 0 && <p className="p-4 text-[13px] text-gray-700">Aucun contrôle ne correspond.</p>}
        {domains.map(([id, name]) => {
          const all = items.filter((i) => i.domainId === id)
          const rows = shown.filter((i) => i.domainId === id)
          if (rows.length === 0) return null
          return (
            <DomainRows key={id} name={name} rows={rows} total={all.length} done={all.filter((i) => i.assessment && !isEditable(i.assessment.status)).length}
              forceOpen={searching} currentId={currentId} selected={selected} selectable={items.some(isSelectable)} onOpen={onOpen} onSelect={onSelect} />
          )
        })}
      </div>
      <ListLegend />
    </div>
  )
}
