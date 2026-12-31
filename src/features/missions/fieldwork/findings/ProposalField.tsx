import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { AREA } from '../../scoping/formStyles'
import { TEXT_LINK } from '../../frame/frameStyles'
import { FindingOptionList } from './FindingOptionList'

interface ProposalFieldProps {
  label: string
  value: string
  proposals: string[]
  /** Liste ouverte tant que le champ est vide. */
  openWhenEmpty?: boolean
  error?: string | null
  rows?: number
  onChange: (value: string) => void
  onPick?: (value: string) => void
}

/** Texte d'un constat : choisi parmi les propositions enregistrées, ou écrit. */
export function ProposalField({ label, value, proposals, openWhenEmpty = false, error, rows = 3, onChange, onPick = onChange }: ProposalFieldProps): JSX.Element {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [writing, setWriting] = useState(false)
  const choosing = openWhenEmpty && !writing && value.trim() === '' && proposals.length > 0
  const pick = (v: string): void => { onPick(v); setOpen(false) }

  return (
    <div className="min-w-0">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-semibold text-gray-900">{label}</label>
        {proposals.length > 0 && !choosing && (
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex min-h-6 items-center gap-1 whitespace-nowrap text-[13px] font-semibold text-forest-700 hover:text-forest-900" aria-label={`${proposals.length} choix pour ${label.toLowerCase()}`}>
            {proposals.length} choix <ChevronDown size={15} aria-hidden="true" className={open ? 'rotate-180' : ''} />
          </button>
        )}
      </div>
      {(open || choosing) && <FindingOptionList options={proposals} value={value} onPick={pick} />}
      {choosing
        ? <button type="button" id={id} className={TEXT_LINK} onClick={() => setWriting(true)}>Écrire moi-même</button>
        : <textarea id={id} rows={rows} value={value} autoFocus={writing && value === ''} aria-invalid={Boolean(error)} onChange={(e) => onChange(e.target.value)} className={AREA} />}
      {error && <p role="alert" data-field-error className="mt-1 text-[13px] text-red-700">{error}</p>}
    </div>
  )
}
