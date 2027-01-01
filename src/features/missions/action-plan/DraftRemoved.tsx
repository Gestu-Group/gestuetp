import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { PLAN_REMOVAL_REASONS } from '../../../lib/constants'
import { plural } from '../../../lib/plural'
import { CARD } from '../frame/frameStyles'
import type { PlanItem } from './planModel'

/** Actions retirées, avec leur motif. L'écart reste dans le rapport. */
export function DraftRemoved({ items, busy, onRestore }: { items: PlanItem[]; busy: boolean; onRestore: (item: PlanItem) => void }): JSX.Element | null {
  if (items.length === 0) return null
  return (
    <details className={`${CARD} text-[13px]`}>
      <summary className="min-h-6 cursor-pointer font-semibold text-forest-700">{plural(items.length, 'action retirée du plan', 'actions retirées du plan')}</summary>
      <ul className="mt-2 divide-y divide-gray-200">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">
              <p className="font-semibold text-gray-900">{item.title}</p>
              <p className="text-gray-700">{PLAN_REMOVAL_REASONS.find((r) => r.value === item.removal_reason)?.label}{item.removal_note ? ` : ${item.removal_note}` : ''}</p>
              {item.findings.length > 1 && <p className="text-gray-700">{item.findings.length} écarts regroupés</p>}
            </div>
            <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={busy} aria-label={`Remettre dans le plan : ${item.title}`} onClick={() => onRestore(item)}>Remettre</button>
          </li>
        ))}
      </ul>
    </details>
  )
}
