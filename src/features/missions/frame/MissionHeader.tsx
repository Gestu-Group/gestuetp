import { Clock } from 'lucide-react'
import type { MissionDetail } from '../useMissionDetail'
import { MissionMenu } from './MissionMenu'
import { deadlineOf, periodLabel } from './missionDates'

const TONE = {
  late: 'bg-red-50 text-red-700',
  soon: 'bg-amber-50 text-amber-800',
  calm: 'bg-gray-100 text-gray-800',
} as const

interface MissionHeaderProps {
  mission: MissionDetail
  onEditDate?: () => void
}

/** Nom complet, repères et échéance réelle de la mission. */
export function MissionHeader({ mission, onEditDate }: MissionHeaderProps): JSX.Element {
  const deadline = deadlineOf(mission)
  const framework = [mission.framework?.name, mission.framework?.version && `version ${mission.framework.version}`].filter(Boolean).join(', ')
  const facts = [mission.client?.name, framework, periodLabel(mission.start_date, mission.end_date)].filter(Boolean)
  return (
    <div className="flex items-start justify-between gap-3 pb-3 pt-4">
      <div className="min-w-0">
        <h1 className="text-xl font-bold leading-snug text-gray-900 [overflow-wrap:anywhere]">{mission.name}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-gray-700">
          {facts.map((f) => <span key={f}>{f}</span>)}
          {deadline && (
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[deadline.tone]}`}>
              {deadline.tone !== 'calm' && <Clock size={12} aria-hidden="true" />}{deadline.text}
            </span>
          )}
        </div>
      </div>
      <MissionMenu mission={mission} onEditDate={onEditDate} />
    </div>
  )
}
