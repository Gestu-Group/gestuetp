import { SECONDARY_BUTTON, QUIET_BUTTON } from '../../../components/ui/buttonStyles'
import { plural } from '../../../lib/plural'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { longDate } from '../frame/missionDates'
import { TAG } from '../scoping/formStyles'
import { isItemPast, itemDeadline, type PlanItem } from './planModel'
import { ShowMore } from './ShowMore'

interface DraftGroupProps { title: string; items: PlanItem[]; onEdit: (item: PlanItem) => void; onRemove: (item: PlanItem) => void }

/** Actions d'une même gravité, avec ce que le client devra faire. */
export function DraftGroup({ title, items, onEdit, onRemove }: DraftGroupProps): JSX.Element | null {
  if (items.length === 0) return null
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className={CARD_TITLE}>{title}</h2><p className="text-[13px] text-gray-700">{plural(items.length, 'action', 'actions')}</p></div>
      <ShowMore items={items}>
        {(item) => (
          <li key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1 text-[13px] [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-gray-900">{item.title}</h3>
                {item.findings.length > 1 && <span className={`${TAG} bg-gray-100 text-gray-800`}>{item.findings.length} écarts regroupés</span>}
              </div>
              <p className="line-clamp-2 text-gray-700">{item.findings.map((f) => f.description?.trim()).filter(Boolean).join(' ') || item.findings[0]?.control_name}</p>
              {isItemPast(item)
                ? <p className="font-semibold text-red-700">Échéance passée : {longDate(itemDeadline(item))}. Changez-la avant l&rsquo;envoi.</p>
                : <p className="text-gray-700">À terminer avant le {longDate(itemDeadline(item))}</p>}
            </div>
            <div className="flex gap-2">
              <button type="button" className={`${SECONDARY_BUTTON} min-h-11 flex-1`} aria-label={`Modifier : ${item.title}`} onClick={() => onEdit(item)}>Modifier</button>
              <button type="button" className={`${QUIET_BUTTON} min-h-11 flex-1`} aria-label={`Retirer du plan : ${item.title}`} onClick={() => onRemove(item)}>Retirer</button>
            </div>
          </li>
        )}
      </ShowMore>
    </section>
  )
}
