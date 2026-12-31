export type PlanningTabKey = 'programme' | 'calendar' | 'interviews' | 'team'
export interface PlanningTabItem { key: PlanningTabKey; label: string; count?: number; attention?: boolean }

/** Onglets de la planification. Le nombre et le contenu viennent de la même lecture. */
export function PlanningTabs({ items, active, onOpen }: { items: PlanningTabItem[]; active: PlanningTabKey; onOpen: (key: PlanningTabKey) => void }): JSX.Element {
  return (
    <nav aria-label="Planification" className="flex gap-1 overflow-x-auto border-b border-gray-200">
      {items.map((i) => (
        <button key={i.key} type="button" aria-current={active === i.key ? 'page' : undefined} onClick={() => onOpen(i.key)}
          className={`relative -mb-px inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm ${active === i.key ? 'border-forest-700 font-semibold text-forest-900' : 'border-transparent font-medium text-gray-700 hover:text-gray-900'}`}>
          {i.label}
          {i.count !== undefined && <span className="rounded-full bg-gray-100 px-2 text-xs font-semibold text-gray-700">{i.count}</span>}
          {i.attention && <span className="h-2 w-2 rounded-full bg-red-700"><span className="sr-only">Décision attendue</span></span>}
        </button>
      ))}
    </nav>
  )
}
