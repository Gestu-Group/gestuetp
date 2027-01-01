import { QUIET_BUTTON } from '../../../components/ui/buttonStyles'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { longDate } from '../frame/missionDates'
import { CHECK } from '../scoping/formStyles'
import { isItemPast, itemDeadline, type PlanItem } from './planModel'

interface OptionalItemsProps { items: PlanItem[]; busy: boolean; onToggle: (item: PlanItem, on: boolean) => void; onEdit: (item: PlanItem) => void }

/** Points d'attention : dans le rapport de toute façon, dans le plan seulement si l'équipe les coche. */
export function OptionalItems({ items, busy, onToggle, onEdit }: OptionalItemsProps): JSX.Element | null {
  if (items.length === 0) return null
  const kept = items.filter((i) => i.state === 'kept').length
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className={CARD_TITLE}>Points d&rsquo;attention</h2><p className="text-[13px] text-gray-700">{kept} retenu{kept > 1 ? 's' : ''} sur {items.length}</p></div>
      <p className="mt-1 text-[13px] text-gray-700">Ils figurent dans le rapport. Cochez ceux que vous voulez aussi mettre dans le plan.</p>
      <ul className="mt-2 divide-y divide-gray-200">
        {items.map((item) => {
          const on = item.state === 'kept'
          return (
            <li key={item.id} className="flex items-center gap-2 py-1">
              <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-[13px] [overflow-wrap:anywhere]">
                <input type="checkbox" className={CHECK} checked={on} aria-disabled={busy} onChange={(e) => { if (!busy) onToggle(item, e.target.checked) }} />
                <span><span className="block font-semibold text-gray-900">{item.title}</span>{on && <span className={isItemPast(item) ? 'font-semibold text-red-700' : 'text-gray-700'}>{isItemPast(item) ? 'Échéance passée : ' : 'À terminer avant le '}{longDate(itemDeadline(item))}</span>}</span>
              </label>
              {on && <button type="button" className={`${QUIET_BUTTON} min-h-11`} aria-label={`Modifier : ${item.title}`} onClick={() => onEdit(item)}>Modifier</button>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
