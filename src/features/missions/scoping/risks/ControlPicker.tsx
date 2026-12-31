import { useState } from 'react'
import { plural } from '../../../../lib/plural'
import { matches, suggestControls, type ControlInfo } from '../controls/controlIndex'
import { CHECK, HINT, INPUT, LABEL } from '../formStyles'

interface ControlPickerProps {
  /** Titre et description du risque, pour proposer des contrôles proches. */
  text: string
  controls: ControlInfo[]
  value: string[]
  onChange: (ids: string[]) => void
}

/** Contrôles à examiner en premier pour un risque : les plus proches en haut, tous les autres ensuite. */
export function ControlPicker({ text, controls, value, onChange }: ControlPickerProps): JSX.Element {
  const [query, setQuery] = useState('')
  // Déjà cochés à l'ouverture : ils restent en tête, même si on les décoche.
  const [initial] = useState(value)
  const chosen = new Set(value)
  const suggested = suggestControls(text, controls)
  const top = [...controls.filter((c) => initial.includes(c.id)), ...suggested.filter((c) => !initial.includes(c.id))]
  const isTop = new Set(top.map((c) => c.id))
  const searching = query.trim() !== ''
  const groups = searching
    ? [{ title: 'Résultats', items: controls.filter((c) => matches(c, query)) }]
    : [{ title: 'Choisis et proposés', items: top }, { title: 'Tous les contrôles audités', items: controls.filter((c) => !isTop.has(c.id)) }]

  return (
    <div>
      <label htmlFor="controles-du-risque" className={LABEL}>Contrôles à examiner en premier</label>
      <p className={HINT}>{value.length > 0 ? plural(value.length, 'contrôle choisi', 'contrôles choisis') : 'Aucun contrôle choisi pour le moment'}</p>
      <input id="controles-du-risque" type="text" placeholder="Chercher un contrôle" className={INPUT} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} />
      <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-gray-300 px-3 py-1" tabIndex={0} role="group" aria-label="Contrôles">
        {groups.filter((g) => searching || g.items.length > 0).map((g) => (
          <div key={g.title} className="py-2">
            <p className="text-[13px] font-semibold text-gray-700">{g.title}</p>
            {g.items.length === 0 && <p className="py-2 text-[13px] text-gray-700">Aucun contrôle ne correspond.</p>}
            {g.items.map((c) => (
              <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px]">
                <input type="checkbox" className={CHECK} checked={chosen.has(c.id)} onChange={(e) => onChange(e.target.checked ? [...value, c.id] : value.filter((id) => id !== c.id))} />
                <span className="min-w-0"><span className="block text-gray-900">{c.name}</span><span className="block text-gray-600">{c.code}, {c.domain}</span></span>
              </label>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
