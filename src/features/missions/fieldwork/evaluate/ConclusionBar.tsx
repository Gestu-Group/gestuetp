import { CONFORMITY_LABELS } from '../findings/conformityRules'
import type { ConformityLevel } from '../../mission-constants'

const LEVELS: ConformityLevel[] = ['c', 'lc', 'pc', 'nc', 'na']

/** Les cinq niveaux sur une ligne, en noms complets. Empilés quand la place manque. */
export function ConclusionBar({ level, deduced, onChange }: { level: string | null; deduced: ConformityLevel | null; onChange: (level: ConformityLevel) => void }): JSX.Element {
  return (
    <fieldset className="@container">
      <legend className="mb-2 text-[13px] text-gray-800"><span className="font-bold text-gray-900">Votre conclusion</span> {level === deduced ? 'déduite de vos constats, modifiable' : `modifiée par vous. Vos constats donnent « ${deduced ? CONFORMITY_LABELS[deduced] : ''} ».`}</legend>
      <div className="flex flex-col divide-y divide-gray-400 overflow-hidden rounded-lg border border-gray-400 @min-[500px]:flex-row @min-[500px]:divide-x @min-[500px]:divide-y-0">
        {LEVELS.map((l) => (
          <label key={l} className={`flex min-h-11 grow cursor-pointer items-center whitespace-nowrap px-3 text-xs font-semibold has-focus-visible:outline-2 has-focus-visible:-outline-offset-4 has-focus-visible:outline-current @min-[500px]:justify-center @min-[500px]:px-1 ${level === l ? 'bg-forest-700 text-white' : 'bg-white text-gray-900 hover:bg-gray-50'}`}>
            <input type="radio" name="conclusion" className="sr-only" checked={level === l} onChange={() => onChange(l)} /> {CONFORMITY_LABELS[l]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
