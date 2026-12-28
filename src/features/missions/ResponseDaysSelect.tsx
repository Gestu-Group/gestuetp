import { DOCUMENT_RESPONSE_DAYS } from '../../lib/constants'

interface Props { value: number; disabled: boolean; onChange: (days: number) => void }

/** Délai laissé au client pour envoyer les documents demandés. */
export function ResponseDaysSelect({ value, disabled, onChange }: Props): JSX.Element {
  return (
    <label className="flex items-center gap-2 text-[12px] text-gray-700">
      Délai
      <select value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}
        className="border border-gray-400 rounded-lg px-2 py-1.5 text-[12px] bg-white">
        {DOCUMENT_RESPONSE_DAYS.map((d) => <option key={d} value={d}>{d} jours</option>)}
      </select>
    </label>
  )
}
