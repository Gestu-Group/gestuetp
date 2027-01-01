import { Check, Clock, Flag, Undo2, Upload } from 'lucide-react'
import { STATUS_LABELS, type WorkItem, type WorkStatus } from '../fieldworkModel'

const ICONS: Record<WorkStatus, { tone: string; icon: JSX.Element | null }> = {
  approved: { tone: 'border-green-700 bg-green-100 text-green-800', icon: <Check size={12} /> },
  submitted: { tone: 'border-gold-600 bg-gold-200 text-gray-900', icon: <Upload size={12} /> },
  todo: { tone: 'border-dashed border-gray-500 bg-white', icon: null },
  returned: { tone: 'border-red-700 bg-red-50 text-red-700', icon: <Undo2 size={12} /> },
  waiting: { tone: 'border-blue-800 bg-blue-50 text-blue-800', icon: <Clock size={12} /> },
}

export function StatusIcon({ status }: { status: WorkStatus }): JSX.Element {
  const { tone, icon } = ICONS[status]
  return <span aria-hidden="true" className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border ${tone}`}>{icon}</span>
}

type Level = NonNullable<WorkItem['risk']>['level']
const isHigh = (level: Level['value']): boolean => level === 'critical' || level === 'high'

/** Drapeau plein : risque critique ou élevé. Vide : moyen ou faible. */
export function RiskFlag({ level }: { level: Level['value'] }): JSX.Element {
  return <Flag size={14} aria-hidden="true" className="shrink-0 text-red-800" fill={isHigh(level) ? 'currentColor' : 'none'} />
}

export function ListLegend(): JSX.Element {
  // L'ordre de la maquette : états, puis risques.
  const states: WorkStatus[] = ['approved', 'submitted', 'todo', 'returned', 'waiting']
  return (
    <ul aria-label="Légende" className="grid grid-cols-2 gap-x-3 gap-y-1.5 px-1 text-[13px] text-gray-800">
      {states.map((s) => <li key={s} className="flex items-center gap-2"><StatusIcon status={s} /> {STATUS_LABELS[s]}</li>)}
      <li className="flex items-center gap-2"><span className="grid w-[22px] place-items-center"><RiskFlag level="high" /></span> Risque élevé</li>
      <li className="flex items-center gap-2"><span className="grid w-[22px] place-items-center"><RiskFlag level="medium" /></span> Risque moyen</li>
    </ul>
  )
}
