import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { MissionCalendarEntry } from '../../../types/database.types'
import { datesLabel, milestonesOf } from '../../missions/planning/calendar/milestones'
import type { ClientMissionDetail } from '../missions/useClientMissionDetail'
import { CARD, HomeSection } from './HomeSection'

/** Dates prévues des grandes étapes, fixées par l'équipe d'audit. */
export function MilestonesCard({ mission }: { mission: ClientMissionDetail }): JSX.Element | null {
  const [entries, setEntries] = useState<Pick<MissionCalendarEntry, 'slot' | 'start_date' | 'end_date'>[]>([])
  useEffect(() => {
    const ac = new AbortController()
    void supabase.rpc('client_mission_milestones', { p_mission: mission.id }).abortSignal(ac.signal).then(({ data, error }) => {
      if (ac.signal.aborted) return
      if (error) { console.error('MilestonesCard:', error.message); return }
      setEntries(data ?? [])
    })
    return () => ac.abort()
  }, [mission.id])
  const steps = milestonesOf(mission, entries).filter((m) => m.dates)
  if (steps.length === 0 || mission.status === 'closure') return null
  return (
    <HomeSection id="calendrier" title="Calendrier prévu">
      <ul className={`divide-y divide-gray-200 px-4 text-[13px] ${CARD}`}>
        {steps.map((m) => m.dates && <li key={m.slot} className="py-3"><span className="block font-semibold text-gray-900">{m.label}</span><span className="block text-gray-700">{datesLabel(m.dates)}</span></li>)}
      </ul>
    </HomeSection>
  )
}
