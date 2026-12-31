import { useState } from 'react'
import { Lightbulb } from 'lucide-react'
import { plural } from '../../../../lib/plural'
import { matches, suggestControls, type ControlInfo } from '../controls/controlIndex'
import { CHECK, HINT, INPUT, LABEL } from '../formStyles'

interface ControlPickerProps {
  /** Titre et description du risque, pour proposer des contrôles proches. */
  text: string
  controls: ControlInfo[]
  value: string[]
  onChange: (ids: string[]) => void
  /** Textes et propositions d'un autre usage que le risque. */
  use?: { legend: string; hint: string; proposed: string; reason: string; empty: string; first: ControlInfo[] }
}

const FOR_RISK: Omit<NonNullable<ControlPickerProps['use']>, 'first'> = {
  legend: 'Contrôles à examiner en premier', hint: '', proposed: 'pour ce risque', reason: 'D’après les mots du risque.',
  empty: 'Des contrôles vous sont proposés quand les mots du risque leur correspondent.',
}

/** Contrôles à examiner en premier pour un risque : les propositions à part, tous les autres ensuite. */
export function ControlPicker({ text, controls, value, onChange, use }: ControlPickerProps): JSX.Element {
  const [query, setQuery] = useState('')
  // Déjà cochés à l'ouverture : ils restent en tête, même si on les décoche.
  const [initial] = useState(value)
  const chosen = new Set(value)
  const words = use ?? FOR_RISK
  const first = use?.first ?? []
  const suggested = [...first, ...suggestControls(text, controls).filter((c) => !first.some((f) => f.id === c.id))].filter((c) => !initial.includes(c.id))
  const apart = new Set([...initial, ...suggested.map((c) => c.id)])
  const searching = query.trim() !== ''
  const groups = searching
    ? [{ title: 'Résultats de la recherche', items: controls.filter((c) => matches(c, query)) }]
    : [{ title: 'Déjà choisis', items: controls.filter((c) => initial.includes(c.id)) }, { title: suggested.length > 0 ? 'Autres contrôles' : 'Tous les contrôles', items: controls.filter((c) => !apart.has(c.id)) }]

  const choice = (c: ControlInfo): JSX.Element => (
    <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px]">
      <input type="checkbox" className={CHECK} checked={chosen.has(c.id)} onChange={(e) => onChange(e.target.checked ? [...value, c.id] : value.filter((id) => id !== c.id))} />
      <span className="min-w-0"><span className="block font-medium text-gray-900">{c.name}</span><span className="block text-gray-600">{c.code}, {c.domain}</span></span>
    </label>
  )

  return (
    <fieldset className="min-w-0">
      <legend className={LABEL}>{words.legend}</legend>
      {words.hint && <p className={HINT}>{words.hint}</p>}
      <p className={HINT}>{value.length > 0 ? plural(value.length, 'contrôle choisi', 'contrôles choisis') : 'Aucun contrôle choisi pour le moment'}</p>
      {suggested.length > 0 ? (
        <div role="group" aria-labelledby="controles-proposes" className="mt-2 rounded-lg border-2 border-forest-500 bg-forest-50 p-3">
          <p id="controles-proposes" className="flex items-center gap-2 text-sm font-semibold text-forest-900"><Lightbulb size={16} className="shrink-0" aria-hidden="true" /> {plural(suggested.length, 'contrôle proposé', 'contrôles proposés')} {words.proposed}</p>
          <p className="text-[13px] text-gray-700">{words.reason} Cochez ceux que vous retenez.</p>
          <div className="mt-1">{suggested.map(choice)}</div>
        </div>
      ) : <p className={HINT}>{words.empty}</p>}
      <label htmlFor="controles-du-risque" className="mt-3 block text-[13px] font-semibold text-gray-900">Chercher un autre contrôle</label>
      <input id="controles-du-risque" type="text" placeholder="Nom ou code du contrôle" className={INPUT} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} />
      <div className="mt-2 max-h-52 overflow-y-auto rounded-lg border border-gray-300 px-3 py-1" tabIndex={0} role="group" aria-label="Contrôles">
        {groups.filter((g) => searching || g.items.length > 0).map((g) => (
          <div key={g.title} className="py-2">
            <p className="text-[13px] font-semibold text-gray-700">{g.title}</p>
            {g.items.length === 0 && <p className="py-2 text-[13px] text-gray-700">Aucun contrôle ne correspond.</p>}
            {g.items.map(choice)}
          </div>
        ))}
      </div>
    </fieldset>
  )
}
