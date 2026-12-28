import { INTERVIEW_DURATIONS } from '../../../lib/constants'
import { durationLabel } from '../../client-portal/missions/interviews'

export interface InterviewTime { time: string; duration: number; location: string }

interface Props { value: InterviewTime; onChange: (value: InterviewTime) => void }

const INPUT = 'w-full px-3 py-2 border border-gray-200 rounded-lg text-[13px] outline-none focus:border-forest-500 bg-white'
const LABEL = 'block text-xs font-medium text-gray-700 mb-1'

/** Heure, durée et lieu : le client les lit dans son portail et dans l'avis qu'il reçoit. */
export function InterviewTimeFields({ value, onChange }: Props): JSX.Element {
  // Une durée enregistrée hors de la liste reste proposée.
  const durations = [...new Set<number>([...INTERVIEW_DURATIONS, value.duration])].sort((a, b) => a - b)
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="interview-time" className={LABEL}>Heure</label>
          <input id="interview-time" type="time" required value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value })} className={INPUT} />
        </div>
        <div>
          <label htmlFor="interview-duration" className={LABEL}>Durée</label>
          <select id="interview-duration" value={value.duration} onChange={(e) => onChange({ ...value, duration: Number(e.target.value) })} className={INPUT}>
            {durations.map((d) => <option key={d} value={d}>{durationLabel(d)}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="interview-place" className={LABEL}>Lieu ou lien de visioconférence (facultatif)</label>
        <input id="interview-place" type="text" maxLength={500} value={value.location} onChange={(e) => onChange({ ...value, location: e.target.value })} className={INPUT} />
      </div>
      <p className="text-[12px] text-gray-600">Le client voit le titre, la date, l&apos;heure et le lieu. Il ne voit pas vos notes.</p>
    </div>
  )
}
