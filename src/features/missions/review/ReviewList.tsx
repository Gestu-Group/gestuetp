import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { STATUS_LABELS } from '../fieldwork/fieldworkModel'
import { RiskFlag, StatusIcon } from '../fieldwork/list/StatusIcon'
import { matches } from '../scoping/controls/controlIndex'
import { CHECK, HINT } from '../scoping/formStyles'
import type { ReviewEntry, ReviewGroup } from './reviewModel'

interface ReviewListProps {
  groups: ReviewGroup[]
  currentId: string
  /** Contrôles cochés, à valider ensemble. */
  selected: Set<string>
  selectable: (e: ReviewEntry) => boolean
  onOpen: (controlId: string) => void
  onSelect: (controlIds: string[], on: boolean) => void
}

const countOf = (g: ReviewGroup): string => (g.read === undefined ? String(g.entries.length) : `${g.read} sur ${g.entries.length}`)

export function ReviewList({ groups, ...rest }: ReviewListProps): JSX.Element {
  const [search, setSearch] = useState('')
  const shown = groups.map((g) => ({ ...g, rows: g.entries.filter((e) => matches(e.item, search)) })).filter((g) => g.rows.length > 0)
  return (
    <div className="flex flex-col gap-3 xl:h-full">
      <div className="relative">
        <Search size={17} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
        <input type="search" aria-label="Chercher un contrôle" placeholder="Chercher un contrôle" value={search} onChange={(e) => setSearch(e.target.value)}
          className="block min-h-11 w-full rounded-lg border border-gray-400 bg-white pl-10 pr-3 text-sm text-gray-900 placeholder:text-gray-600" />
      </div>
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white xl:min-h-0 xl:flex-1 xl:overflow-y-auto">
        {shown.length === 0 && <p className="p-4 text-[13px] text-gray-700">Aucun contrôle ne correspond.</p>}
        {shown.map((g) => <GroupRows key={g.key} group={g} rows={g.rows} forceOpen={search.trim() !== ''} {...rest} />)}
      </div>
    </div>
  )
}

interface GroupRowsProps extends Omit<ReviewListProps, 'groups'> { group: ReviewGroup; rows: ReviewEntry[]; forceOpen: boolean }

function GroupRows({ group, rows, forceOpen, currentId, selected, selectable, onOpen, onSelect }: GroupRowsProps): JSX.Element {
  const holdsCurrent = rows.some((r) => r.item.controlId === currentId)
  const [open, setOpen] = useState(holdsCurrent || (group.key !== 'done' && group.read !== group.entries.length))
  const [seen, setSeen] = useState(currentId)
  if (seen !== currentId) { setSeen(currentId); if (holdsCurrent) setOpen(true) }
  const current = useRef<HTMLLIElement>(null)
  useEffect(() => { if (open && holdsCurrent) current.current?.scrollIntoView({ block: 'nearest' }) }, [open, holdsCurrent, currentId])
  const free = rows.filter(selectable).map((r) => r.item.controlId)
  const all = free.every((id) => selected.has(id))

  return (
    <section className="border-b border-gray-200 last:border-b-0">
      <h3>
        <button type="button" aria-expanded={open || forceOpen} disabled={forceOpen} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center gap-2 px-3.5 py-2 text-left text-sm hover:bg-gray-50">
          <span className="min-w-0 flex-1 font-bold text-gray-900">{group.title}</span>
          <span className="shrink-0 text-[13px] text-gray-700">{countOf(group)}</span>
          {!forceOpen && <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-gray-600 ${open ? 'rotate-180' : ''}`} />}
        </button>
      </h3>
      {(open || forceOpen) && (
        <>
          {group.hint && <p className={`${HINT} px-3.5 pb-2`}>{group.hint}</p>}
          {free.length > 1 && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 border-t border-gray-200 px-2 text-[13px] font-semibold text-gray-900">
              <input type="checkbox" className={CHECK} checked={all} onChange={(e) => onSelect(free, e.target.checked)} /> Tout cocher
            </label>
          )}
          <ul>
            {rows.map((r) => {
              const { item } = r
              const on = item.controlId === currentId
              return (
                <li key={item.controlId} ref={on ? current : undefined} className={`flex items-center border-l-[3px] border-t border-t-gray-200 ${on ? 'border-l-forest-700 bg-forest-50' : 'border-l-transparent hover:bg-gray-50'}`}>
                  {selectable(r) && <span className="grid w-9 shrink-0 place-items-center"><input type="checkbox" className={CHECK} checked={selected.has(item.controlId)} onChange={(e) => onSelect([item.controlId], e.target.checked)} aria-label={`Cocher ${item.code} ${item.name}`} /></span>}
                  <button type="button" aria-current={on || undefined} title={item.name} onClick={() => onOpen(item.controlId)} className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 py-2 pr-3 text-left text-[13px] ${selectable(r) ? '' : 'pl-3'}`}>
                    <StatusIcon status={item.status} />
                    <span className="max-w-20 shrink-0 truncate text-gray-700">{item.code}</span>
                    <span className={`min-w-0 flex-1 truncate text-gray-900 ${on ? 'font-bold' : 'font-medium'}`}>{item.name}</span>
                    <span className="sr-only">, {STATUS_LABELS[item.status]}</span>
                    {item.risk && <RiskFlag level={item.risk.level.value} />}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
