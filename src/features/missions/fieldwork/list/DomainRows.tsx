import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { STATUS_LABELS, isSelectable, type WorkItem } from '../fieldworkModel'
import { TEXT_LINK } from '../../frame/frameStyles'
import { CHECK } from '../../scoping/formStyles'
import { RiskFlag, StatusIcon } from './StatusIcon'

interface DomainRowsProps {
  name: string
  rows: WorkItem[]
  total: number
  done: number
  /** Recherche ou filtre actif : tout ce qui correspond est visible. */
  forceOpen: boolean
  currentId: string | null
  selected: Set<string>
  selectable: boolean
  onOpen: (controlId: string) => void
  onSelect: (controlIds: string[], on: boolean) => void
}

export function DomainRows({ name, rows, total, done, forceOpen, currentId, selected, selectable, onOpen, onSelect }: DomainRowsProps): JSX.Element {
  const holdsCurrent = rows.some((r) => r.controlId === currentId)
  const [open, setOpen] = useState(holdsCurrent)
  const current = useRef<HTMLLIElement>(null)
  // Le contrôle ouvert reste visible dans la liste, même après un passage au suivant.
  const [seen, setSeen] = useState(currentId)
  if (seen !== currentId) { setSeen(currentId); if (holdsCurrent) setOpen(true) }
  useEffect(() => { if (open && holdsCurrent) current.current?.scrollIntoView({ block: 'nearest' }) }, [open, holdsCurrent, currentId])
  const shown = open || forceOpen
  const free = rows.filter(isSelectable)
  const left = free.filter((r) => !selected.has(r.controlId))

  return (
    <section className="border-b border-gray-200 last:border-b-0">
      <h3>
        <button type="button" aria-expanded={shown} disabled={forceOpen} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center gap-2 px-3.5 py-2 text-left text-sm hover:bg-gray-50">
          <span className="min-w-0 flex-1"><span className="font-bold text-gray-900">{name}</span> <span className="whitespace-nowrap text-[13px] text-gray-700">{done} {done > 1 ? 'évalués' : 'évalué'} sur {total}</span></span>
          {!forceOpen && <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-gray-600 ${open ? 'rotate-180' : ''}`} />}
        </button>
      </h3>
      {shown && (
        <ul>
          {left.length > 0 && left.length < free.length && (
            <li className="border-t border-gray-200 px-3.5">
              <button type="button" className={TEXT_LINK} onClick={() => onSelect(free.map((r) => r.controlId), true)}>Sélectionner les {free.length} contrôles possibles</button>
            </li>
          )}
          {rows.map((r) => {
            const on = r.controlId === currentId
            return (
              <li key={r.controlId} ref={on ? current : undefined} className={`flex items-center border-l-[3px] border-t border-t-gray-200 ${on ? 'border-l-forest-700 bg-forest-50' : 'border-l-transparent hover:bg-gray-50'}`}>
                {selectable && (
                  <span className="grid w-9 shrink-0 place-items-center">
                    {isSelectable(r) && <input type="checkbox" className={CHECK} checked={selected.has(r.controlId)} onChange={(e) => onSelect([r.controlId], e.target.checked)} aria-label={`Sélectionner ${r.code} ${r.name}`} />}
                  </span>
                )}
                <button type="button" aria-current={on || undefined} title={r.name} onClick={() => onOpen(r.controlId)} className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 py-2 pr-3 text-left text-[13px] ${selectable ? '' : 'pl-3'}`}>
                  <StatusIcon status={r.status} />
                  <span className="max-w-20 shrink-0 truncate text-gray-700">{r.code}</span>
                  <span className={`min-w-0 flex-1 truncate text-gray-900 ${on ? 'font-bold' : 'font-medium'}`}>{r.name}</span>
                  <span className="sr-only">, {STATUS_LABELS[r.status]}{r.risk ? `, risque ${r.risk.level.label.toLowerCase()}` : ''}</span>
                  {r.risk && <RiskFlag level={r.risk.level.value} />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
