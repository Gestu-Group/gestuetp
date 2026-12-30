import { Check } from 'lucide-react'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { CARD, CARD_TITLE } from '../frame/frameStyles'

export interface ChecklistRow {
  key: string
  label: string
  detail: string
  done: boolean
  action?: { label: string; onClick: () => void }
}

/** Ce qui est fait et ce qui manque pour terminer une étape. */
export function ChecklistCard({ title, rows }: { title: string; rows: ChecklistRow[] }): JSX.Element {
  return (
    <section className={CARD}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={CARD_TITLE}>{title}</h2>
        <span className="shrink-0 text-[13px] text-gray-700">{rows.filter((r) => r.done).length} sur {rows.length}</span>
      </div>
      <ul className="mt-2 divide-y divide-gray-200">
        {rows.map((r) => (
          <li key={r.key} className="flex flex-wrap items-center gap-3 py-3">
            <span role="img" aria-label={r.done ? 'Fait' : 'À faire'} className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${r.done ? 'bg-forest-700 text-white' : 'border-2 border-gray-400'}`}>
              {r.done && <Check size={15} />}
            </span>
            <span className="min-w-0 flex-1 basis-40">
              <span className="block text-[13px] font-semibold text-gray-900">{r.label}</span>
              <span className="block text-[13px] text-gray-600">{r.detail}</span>
            </span>
            {!r.done && r.action && <button type="button" className={`${SECONDARY_BUTTON} min-h-11 w-full sm:w-auto`} aria-label={`${r.action.label} : ${r.label}`} onClick={r.action.onClick}>{r.action.label}</button>}
          </li>
        ))}
      </ul>
    </section>
  )
}
