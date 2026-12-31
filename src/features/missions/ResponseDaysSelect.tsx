import { DOCUMENT_RESPONSE_DAYS } from '../../lib/constants'

interface Props { value: number; disabled: boolean; onChange: (days: number) => void }

/** Délai laissé au client pour envoyer les documents demandés. */
export function ResponseDaysSelect({ value, disabled, onChange }: Props): JSX.Element {
  return (
    <label className="flex items-center gap-2 text-[13px] text-gray-900">
      Délai
      <select value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}
        className="border border-gray-400 rounded-lg min-h-11 px-3 text-[13px] bg-white">
        {DOCUMENT_RESPONSE_DAYS.map((d) => <option key={d} value={d}>{d} jours</option>)}
      </select>
    </label>
  )
}
