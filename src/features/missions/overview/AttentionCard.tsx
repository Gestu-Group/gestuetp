import { AlertTriangle, CalendarDays, ClipboardCheck, PencilLine, RotateCcw } from 'lucide-react'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { CARD, CARD_TITLE } from '../frame/frameStyles'

const ICONS = { validate: ClipboardCheck, correct: RotateCcw, evaluate: PencilLine, documents: AlertTriangle, date: CalendarDays } as const

export interface AttentionItem {
  id: keyof typeof ICONS
  title: string
  detail: string
  label: string
  onClick: () => void
}

/** Le reste de ce qui demande une décision, après la prochaine action. */
export function AttentionCard({ items }: { items: AttentionItem[] }): JSX.Element | null {
  if (items.length === 0) return null
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>Aussi à votre attention</h2>
      <ul className="mt-2 divide-y divide-gray-200">
        {items.map(({ id, title, detail, label, onClick }) => {
          const Icon = ICONS[id]
          return (
            <li key={id} className="flex flex-wrap items-center gap-3 py-3">
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700"><Icon size={17} /></span>
              <span className="min-w-0 flex-1 basis-40">
                <span className="block text-[13px] font-semibold text-gray-900">{title}</span>
                <span className="block text-[13px] text-gray-600">{detail}</span>
              </span>
              <button type="button" className={`${SECONDARY_BUTTON} min-h-11 w-full sm:w-auto`} onClick={onClick}>{label}</button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
