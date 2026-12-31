import { plural } from '../../../../lib/plural'
import { fridayOf, mondayOf, shortDay, type CalendarRow, type Dates } from './weeks'

interface CalendarRowEditorProps {
  row: CalendarRow
  weeks: string[]
  others: boolean
  canEdit: boolean
  onChange: (dates: Dates | null) => void
}

const SELECT = 'min-h-11 min-w-0 flex-1 rounded-lg border border-gray-400 bg-white px-2 text-[13px] text-gray-900'

/** Semaines de travail d'un domaine : deux listes pour les choisir, une barre pour les situer. */
export function CalendarRowEditor({ row, weeks, others, canEdit, onChange }: CalendarRowEditorProps): JSX.Element {
  const { dates } = row
  const start = dates ? mondayOf(dates.start_date) : ''
  const end = dates ? mondayOf(dates.end_date) : ''
  const years = new Set(weeks.map((w) => w.slice(0, 4))).size > 1
  const from = weeks.indexOf(start)
  const to = weeks.indexOf(end)
  const pick = (nextStart: string, nextEnd: string): void => {
    if (!nextStart) { onChange(null); return }
    onChange({ start_date: nextStart, end_date: fridayOf(nextEnd < nextStart ? nextStart : nextEnd) })
  }
  return (
    <li className="grid items-center gap-x-5 gap-y-2 py-3 lg:grid-cols-[minmax(0,1fr)_21rem_minmax(0,1.6fr)]">
      <div className="min-w-0 text-[13px]"><p className="font-semibold text-gray-900">{row.label}</p><p className="text-gray-600">{plural(row.count, others ? 'autre contrôle' : 'contrôle', others ? 'autres contrôles' : 'contrôles')}</p></div>
      <div className="flex items-center gap-2 text-[13px] text-gray-700">
        <select aria-label={`Première semaine : ${row.label}`} className={SELECT} value={start} disabled={!canEdit} onChange={(e) => pick(e.target.value, end || e.target.value)}>
          <option value="">À fixer</option>
          {weeks.map((w) => <option key={w} value={w}>{shortDay(w, years)}</option>)}
        </select>
        <span>au</span>
        <select aria-label={`Fin : ${row.label}`} className={SELECT} value={end} disabled={!canEdit || !start} onChange={(e) => pick(start, e.target.value)}>
          {!end && <option value="">À fixer</option>}
          {weeks.filter((w) => w >= start).map((w) => <option key={w} value={w}>{shortDay(fridayOf(w), years)}</option>)}
        </select>
      </div>
      <div aria-hidden="true" className="relative hidden h-7 rounded bg-gray-50 lg:block">
        {from >= 0 && to >= from && <span className={`absolute inset-y-0 rounded ${row.slot === 'priority' ? 'bg-gold-500' : 'bg-forest-700'}`} style={{ left: `${(from / weeks.length) * 100}%`, width: `${((to - from + 1) / weeks.length) * 100}%` }} />}
      </div>
    </li>
  )
}
