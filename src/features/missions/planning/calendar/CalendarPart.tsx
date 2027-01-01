import { useState } from 'react'
import { Check, TriangleAlert } from 'lucide-react'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { useToast } from '../../../../hooks/useToast'
import { plural } from '../../../../lib/plural'
import type { MissionCalendarEntry } from '../../../../types/database.types'
import type { DomainWithControls } from '../../../frameworks/useFrameworkDetail'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import type { MissionDetail } from '../../useMissionDetail'
import { CalendarRowEditor } from './CalendarRowEditor'
import { datesLabel, milestonesOf } from './milestones'
import { MilestonesDialog } from './MilestonesDialog'
import { useCalendarSave } from './useCalendarSave'
import { calendarRows, calendarWarnings, localToday, shortDay, spanOf, weeksOf, weekSpan, type CalendarRow, type Dates } from './weeks'

interface CalendarPartProps {
  mission: MissionDetail
  /** Domaines du périmètre, sans les contrôles exclus. */
  domains: DomainWithControls[]
  priority: Set<string>
  calendar: MissionCalendarEntry[]
  canEdit: boolean
  showClient: boolean
  onSaved: () => void
}

export function CalendarPart({ mission, domains, priority, calendar, canEdit, showClient, onSaved }: CalendarPartProps): JSX.Element {
  const toast = useToast()
  const { save, saving } = useCalendarSave(mission.id, onSaved)
  const [editing, setEditing] = useState(false)
  /** Semaines choisies à l'écran : elles restent affichées pendant l'enregistrement et la relecture. */
  const [chosen, setChosen] = useState<Record<string, Dates | null>>({})
  const rows = calendarRows(domains, priority, calendar).map((r) => (r.key in chosen ? { ...r, dates: chosen[r.key] } : r))
  const weeks = weeksOf(mission, [...calendar, ...rows.flatMap((r) => r.dates ?? [])], localToday())
  const work = spanOf(rows.map((r) => r.dates))
  const total = rows.reduce((n, r) => n + r.count, 0)
  const steps = milestonesOf(mission, calendar)
  const warnings = calendarWarnings(rows, calendar, mission)
  const every = Math.ceil(weeks.length / 7)
  const change = async (row: CalendarRow, dates: Dates | null): Promise<void> => {
    setChosen((c) => ({ ...c, [row.key]: dates }))
    const failure = await save([{ slot: row.slot, domainId: row.domainId, start: dates?.start_date ?? null, end: dates?.end_date ?? null }])
    if (!failure) return
    toast.error(failure)
    setChosen((c) => Object.fromEntries(Object.entries(c).filter(([key]) => key !== row.key)))
  }

  return (
    <div className="space-y-5">
      <section className={CARD}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3"><h2 className={CARD_TITLE}>Travaux, par domaine</h2><span className="text-[13px] text-gray-700">{plural(total, 'contrôle', 'contrôles')}{work && `, ${plural(weekSpan(work), 'semaine', 'semaines')}`}</span></div>
        <p className="mt-1 text-[13px] text-gray-700">Choisissez les semaines de travail de chaque domaine. L&rsquo;équipe les voit{showClient ? ', et le client reçoit seulement les grandes étapes' : ''}.</p>
        <div aria-hidden="true" className="mt-4 hidden gap-x-5 lg:grid lg:grid-cols-[minmax(0,1fr)_21rem_minmax(0,1.6fr)]">
          <span /><span />
          <span className="relative h-5 text-[12px] text-gray-600">{weeks.map((w, i) => i % every === 0 && <span key={w} className="absolute whitespace-nowrap" style={{ left: `${(i / weeks.length) * 100}%` }}>{shortDay(w)}</span>)}</span>
        </div>
        <ul className="divide-y divide-gray-200">
          {rows.map((r) => (
            <CalendarRowEditor key={r.key} row={r} weeks={weeks} others={r.slot === 'domain' && (domains.find((d) => d.id === r.domainId)?.controls.length ?? 0) > r.count} canEdit={canEdit && !saving}
              onChange={(d) => void change(r, d)} />
          ))}
        </ul>
      </section>
      <section className={CARD}>
        <div className="flex items-center justify-between gap-3"><h2 className={CARD_TITLE}>Grandes étapes de la mission</h2>{canEdit && <button type="button" className={`${SECONDARY_BUTTON} min-h-11 shrink-0`} aria-label="Modifier les grandes étapes" onClick={() => setEditing(true)}>Modifier</button>}</div>
        <ul className="mt-2 divide-y divide-gray-200 text-[13px]">
          {steps.map((s) => <li key={s.slot} className="flex flex-wrap justify-between gap-x-3 py-3"><span className="font-semibold text-gray-900">{s.label}</span><span className="text-gray-700">{s.dates ? datesLabel(s.dates) : 'À fixer'}</span></li>)}
        </ul>
      </section>
      {warnings.length > 0 ? (
        <div role="status" className="flex gap-3 rounded-xl border border-gold-500 bg-gold-50 p-4 text-[13px] text-gray-900">
          <TriangleAlert size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
          <div><p className="font-semibold">Vérifiez ces dates</p><ul className="mt-1 space-y-1">{warnings.map((w) => <li key={w}>{w}</li>)}</ul><p className="mt-1 text-gray-700">Vous pouvez quand même commencer les travaux.</p></div>
        </div>
      ) : work && mission.end_date && (
        <p className="flex items-center gap-2 text-[13px] text-gray-800"><Check size={16} aria-hidden="true" className="shrink-0 text-forest-700" /> Le calendrier tient dans les dates de la mission.</p>
      )}
      {editing && <MilestonesDialog milestones={steps} work={work} saving={saving} showClient={showClient} onSave={save} onClose={() => setEditing(false)} />}
    </div>
  )
}
