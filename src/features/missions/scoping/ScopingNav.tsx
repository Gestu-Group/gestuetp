import { Check, Clock } from 'lucide-react'
import type { ScopingTab } from '../missionTab'
import { needLabel, type ScopingItem } from './scopingChecklist'

interface ScopingNavProps { items: ScopingItem[]; active: ScopingTab; onOpen: (tab: ScopingTab) => void }

function Mark({ item }: { item: ScopingItem }): JSX.Element {
  const [label, tone] = item.waiting ? ['En attente', 'bg-gold-200 text-gray-900'] : item.done ? ['Fait', 'bg-forest-700 text-white'] : ['À faire', 'border-2 border-gray-400 bg-white']
  return (
    <span role="img" aria-label={label} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${tone}`}>
      {item.waiting ? <Clock size={14} /> : item.done ? <Check size={14} /> : null}
    </span>
  )
}

/** Parties du cadrage, avec leur état réel. Sur téléphone, une liste déroulante les remplace. */
export function ScopingNav({ items, active, onOpen }: ScopingNavProps): JSX.Element {
  const position = items.findIndex((i) => i.key === active) + 1
  return (
    <nav aria-label="Parties du cadrage">
      <div className="lg:hidden">
        <label htmlFor="partie-cadrage" className="block text-[13px] font-semibold text-gray-900">Partie {position} sur {items.length}</label>
        {/* Cast : les valeurs viennent des parties elles-mêmes. */}
        <select id="partie-cadrage" value={active} onChange={(e) => onOpen(e.target.value as ScopingTab)} className="mt-1.5 min-h-11 w-full rounded-lg border border-gray-400 bg-white px-3 text-sm font-medium">
          {items.map((i) => <option key={i.key} value={i.key}>{i.label} ({needLabel(i).toLowerCase()}) : {i.detail.toLowerCase()}</option>)}
        </select>
      </div>
      <ul className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white lg:block">
        {items.map((i) => (
          <li key={i.key} className="border-b border-gray-200 last:border-b-0">
            <button type="button" aria-current={active === i.key ? 'step' : undefined} onClick={() => onOpen(i.key)} className={`flex min-h-14 w-full items-center gap-3 border-l-[3px] px-4 py-2.5 text-left text-[13px] ${active === i.key ? 'border-forest-700 bg-forest-50' : 'border-transparent hover:bg-gray-50'}`}>
              <Mark item={i} />
              <span className="min-w-0 flex-1"><span className="flex flex-wrap items-baseline justify-between gap-x-2"><span className="font-semibold text-gray-900">{i.label}</span><span className={`text-xs ${i.required ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>{needLabel(i)}</span></span><span className="block text-gray-600">{i.detail}</span></span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[13px] text-gray-700">Vous pouvez terminer le cadrage dès que la partie obligatoire est faite. Les parties conseillées vous seront rappelées.</p>
    </nav>
  )
}
