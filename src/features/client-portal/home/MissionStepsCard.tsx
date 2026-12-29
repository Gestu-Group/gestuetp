import { Check } from 'lucide-react'
import { dayLabel, isPast } from '../../missions/evidenceStatus'
import { CARD, HomeSection } from './HomeSection'
import type { MissionSteps } from './missionSteps'

interface MissionStepsCardProps {
  steps: MissionSteps
  endDate: string | null
  closed: boolean
}

export function MissionStepsCard({ steps, endDate, closed }: MissionStepsCardProps): JSX.Element {
  const overdue = !closed && isPast(endDate)
  return (
    <HomeSection id="etapes" title="Étapes de la mission">
      <div className={`p-5 ${CARD}`}>
        <ol className="space-y-3.5">
          {steps.labels.map((label, i) => {
            const done = i < steps.current || (closed && i === steps.current)
            const now = !closed && i === steps.current
            return (
              <li key={label} aria-current={now ? 'step' : undefined} className="flex items-center gap-3 text-[13.5px]">
                <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold ${done ? 'bg-forest-700 text-white' : now ? 'bg-gold-200 text-[#6B500F]' : 'bg-gray-100 text-gray-700'}`}>
                  {done ? <Check size={15} strokeWidth={3} /> : i + 1}
                </span>
                <span className={`min-w-0 flex-1 text-gray-900 ${now ? 'font-semibold' : ''}`}>{label}</span>
                {done && <span className="text-[13px] text-gray-600">Terminée</span>}
                {now && <span className="rounded-full bg-gold-200 px-2.5 py-0.5 text-[12px] font-semibold text-[#6B500F]">En cours</span>}
              </li>
            )
          })}
        </ol>
        {endDate && !closed && (
          <p className={`mt-4 border-t border-gray-200 pt-3 text-[13px] ${overdue ? 'font-semibold text-red-700' : 'text-gray-600'}`}>
            {overdue ? `Fin prévue le ${dayLabel(endDate)}, date dépassée` : `Fin prévue le ${dayLabel(endDate)}`}
          </p>
        )}
      </div>
    </HomeSection>
  )
}
