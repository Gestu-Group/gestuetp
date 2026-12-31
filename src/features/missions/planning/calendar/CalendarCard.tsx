import { useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import type { MissionCalendarEntry } from '../../../../types/database.types'
import type { DomainWithControls } from '../../../frameworks/useFrameworkDetail'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import type { MissionDetail } from '../../useMissionDetail'
import { datesLabel, milestonesOf } from './milestones'

/** Calendrier de la mission, lu par toute l'équipe. N'apparaît qu'avec au moins une date. */
export function CalendarCard({ mission, domains }: { mission: MissionDetail; domains: Pick<DomainWithControls, 'id' | 'name'>[] }): JSX.Element | null {
  const [calendar, setCalendar] = useState<MissionCalendarEntry[]>([])
  useEffect(() => {
    const ac = new AbortController()
    void supabase.from('mission_calendar').select('*').eq('mission_id', mission.id).order('start_date').abortSignal(ac.signal).then(({ data, error }) => {
      if (ac.signal.aborted) return
      if (error) { console.error('CalendarCard:', error.message); return }
      setCalendar(data ?? [])
    })
    return () => ac.abort()
  }, [mission])
  const work = calendar.filter((e) => e.slot === 'priority' || (e.slot === 'domain' && domains.some((d) => d.id === e.domain_id)))
  const steps = milestonesOf(mission, calendar).filter((m) => m.dates)
  if (work.length + steps.length === 0) return null
  const line = (key: string, label: string, dates: string): JSX.Element => <li key={key} className="flex flex-wrap justify-between gap-x-3 py-2"><span className="font-medium text-gray-900">{label}</span><span className="text-gray-700">{dates}</span></li>
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>Calendrier</h2>
      <ul className="mt-2 divide-y divide-gray-200 text-[13px]">
        {work.map((e) => line(e.id, e.slot === 'priority' ? 'À examiner en premier' : (domains.find((d) => d.id === e.domain_id)?.name ?? ''), datesLabel(e)))}
        {steps.map((m) => m.dates && line(m.slot, m.label, datesLabel(m.dates)))}
      </ul>
    </section>
  )
}
