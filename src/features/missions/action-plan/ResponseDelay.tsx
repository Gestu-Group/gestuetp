import { ACTION_RESPONSE_DAYS } from '../../../lib/constants'
import { longDate } from '../frame/missionDates'
import { HINT, INPUT, LABEL } from '../scoping/formStyles'
import { todayIso } from './actionState'
import { addDays } from './planModel'

export function ResponseDelay({ days, disabled, onChange }: { days: number; disabled: boolean; onChange: (days: number) => void }): JSX.Element {
  return (
    <div>
      <label htmlFor="response-days" className={LABEL}>Délai pour répondre</label>
      <select id="response-days" value={days} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className={INPUT}>
        {ACTION_RESPONSE_DAYS.map((d) => <option key={d} value={d}>{d} jours</option>)}
      </select>
      <p className={`${HINT} mt-1`}>Réponse attendue jusqu&rsquo;au {longDate(addDays(todayIso(), days))}.</p>
    </div>
  )
}
