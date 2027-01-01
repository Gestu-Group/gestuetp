import { useState } from 'react'
import { Plus } from 'lucide-react'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { TEXT_LINK } from '../../frame/frameStyles'
import { CHECK, INPUT } from '../formStyles'
import { mergeNames } from './scopeDraft'

interface ScopeListFieldProps {
  id: string
  title: string
  addLabel: string
  fieldLabel: string
  known: string[]
  value: string[]
  onChange: (next: string[]) => void
}

/** Noms à cocher, avec ajout libre. Un nom ajouté puis décoché reste proposé tant que l'écran est ouvert. */
export function ScopeListField({ id, title, addLabel, fieldLabel, known, value, onChange }: ScopeListFieldProps): JSX.Element {
  const [added, setAdded] = useState<string[]>(value)
  const [name, setName] = useState<string | null>(null)
  const options = mergeNames(known, added)
  const checked = new Set(value.map((v) => v.toLowerCase()))

  const add = (): void => {
    if (!name?.trim()) return
    setAdded(mergeNames(added, [name]))
    onChange(mergeNames(value, [name]))
    setName(null)
  }

  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold text-gray-900">{title}</legend>
      {options.length === 0 && name === null && <p className="mt-2 text-[13px] text-gray-600">Rien pour le moment.</p>}
      <ul className="mt-1">
        {options.map((o) => (
          <li key={o}>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[13px] text-gray-900">
              <input type="checkbox" className={CHECK} checked={checked.has(o.toLowerCase())}
                onChange={(e) => onChange(e.target.checked ? mergeNames(value, [o]) : value.filter((v) => v.toLowerCase() !== o.toLowerCase()))} />
              <span className="min-w-0 [overflow-wrap:anywhere]">{o}</span>
            </label>
          </li>
        ))}
      </ul>
      {name === null ? (
        <button type="button" className={`${TEXT_LINK} mt-1 min-h-10 gap-1.5`} onClick={() => setName('')}><Plus size={15} aria-hidden="true" /> {addLabel}</button>
      ) : (
        <div className="mt-1">
          <label htmlFor={`${id}-nouveau`} className="text-[13px] font-medium text-gray-900">{fieldLabel}</label>
          <input id={`${id}-nouveau`} type="text" autoFocus maxLength={120} value={name} className={INPUT} onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } if (e.key === 'Escape') setName(null) }} />
          <div className="mt-2 flex gap-2">
            <button type="button" className={SECONDARY_BUTTON} disabled={!name.trim()} onClick={add}>Ajouter</button>
            <button type="button" className="min-h-10 px-2 text-[13px] text-gray-700 hover:underline" onClick={() => setName(null)}>Annuler</button>
          </div>
        </div>
      )}
    </fieldset>
  )
}
