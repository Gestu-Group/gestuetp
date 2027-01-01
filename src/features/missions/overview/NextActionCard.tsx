import { ArrowRight, Clock } from 'lucide-react'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import type { ActionTarget, MissionAction } from '../frame/nextAction'

interface NextActionCardProps {
  action: MissionAction
  onGo: (target: ActionTarget) => void
  /** Autre façon de faire la même chose. */
  secondary?: { label: string; onClick: () => void }
}

/** La seule chose à faire maintenant, ou la raison pour laquelle il n'y a rien à faire. */
export function NextActionCard({ action, onGo, secondary }: NextActionCardProps): JSX.Element {
  const { active, target } = action
  const Icon = active ? ArrowRight : Clock
  return (
    <section aria-labelledby="next-action" className={`flex flex-wrap items-center gap-4 rounded-xl border p-5 ${active ? 'border-forest-700 bg-forest-50' : 'border-gray-300 bg-white'}`}>
      <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-forest-700 text-white' : 'bg-gray-100 text-gray-700'}`}><Icon size={22} /></span>
      <div className="min-w-0 flex-1 basis-56">
        <p className={`text-[13px] font-semibold ${active ? 'text-forest-700' : 'text-gray-700'}`}>{active ? 'Prochaine action' : 'Rien à faire pour vous'}</p>
        <h2 id="next-action" className="text-lg font-bold leading-snug text-gray-900">{action.title}</h2>
        <p className="text-[13px] text-gray-700">{action.detail}</p>
      </div>
      {secondary && <button type="button" onClick={secondary.onClick} className={`${SECONDARY_BUTTON} min-h-11 w-full sm:w-auto`}>{secondary.label}</button>}
      {target && (
        <button type="button" onClick={() => onGo(target)} className={`${active ? PRIMARY_BUTTON : SECONDARY_BUTTON} min-h-11 w-full sm:w-auto`}>{target.label}</button>
      )}
    </section>
  )
}
