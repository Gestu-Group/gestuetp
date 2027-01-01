import { useState } from 'react'
import { Search } from 'lucide-react'
import { PRIMARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { plural } from '../../../../lib/plural'
import { CARD, CARD_TITLE, TEXT_LINK } from '../../frame/frameStyles'
import { matches, type ControlInfo } from '../../scoping/controls/controlIndex'
import { CHECK } from '../../scoping/formStyles'
import { AuditorSelect } from './AuditorSelect'
import type { Assignee } from './planningModel'

interface OtherControlsProps {
  title: string
  controls: ControlInfo[]
  holders: Map<string, string>
  names: Map<string, string>
  people: Assignee[]
  disabled: boolean
  canEdit: boolean
  onAssign: (controlIds: string[], auditorId: string) => Promise<boolean>
}

const FIRST = 10
const FIELD = 'min-h-11 rounded-lg border border-gray-400 bg-white px-3 text-[13px] text-gray-900'

export function OtherControls({ title, controls, holders, names, people, disabled, canEdit, onAssign }: OtherControlsProps): JSX.Element {
  const [query, setQuery] = useState('')
  const open = controls.filter((c) => !holders.has(c.id))
  const [show, setShow] = useState<'open' | 'all' | null>(null)
  const [all, setAll] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [target, setTarget] = useState('')
  const filter = show ?? (open.length > 0 ? 'open' : 'all')
  const found = (filter === 'open' ? open : controls).filter((c) => matches(c, query))
  const shown = all ? found : found.slice(0, FIRST)
  // Seuls les contrôles visibles dans la liste sont concernés : pas d'affectation cachée.
  const chosen = picked.filter((id) => found.some((c) => c.id === id))
  const allPicked = found.length > 0 && chosen.length === found.length

  const assign = async (): Promise<void> => { if (await onAssign(chosen, target)) { setPicked([]); setTarget('') } }

  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>{title}</h2>
      <div className="mt-3 flex flex-wrap gap-3">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
          <input type="text" aria-label="Chercher un contrôle" placeholder="Chercher un contrôle" value={query} onChange={(e) => setQuery(e.target.value)} className={`${FIELD} w-full pl-9`} />
        </div>
        <select aria-label="Afficher" value={filter} onChange={(e) => { setShow(e.target.value === 'open' ? 'open' : 'all'); setAll(false) }} className={`${FIELD} w-full sm:w-56`}>
          <option value="open">Sans responsable ({open.length})</option>
          <option value="all">Tous ({controls.length})</option>
        </select>
      </div>
      {canEdit && found.length > 0 && (
        <div className={`mt-3 flex flex-wrap items-center gap-3 rounded-lg p-3 ${chosen.length > 0 ? 'bg-forest-50' : 'bg-gray-50'}`}>
          <label className="flex min-h-11 flex-1 basis-48 cursor-pointer items-center gap-2.5 text-[13px] font-medium text-gray-900">
            <input type="checkbox" className={CHECK} checked={allPicked} onChange={(e) => setPicked(e.target.checked ? found.map((c) => c.id) : [])} />
            {chosen.length > 0 ? plural(chosen.length, 'contrôle sélectionné', 'contrôles sélectionnés') : `Tout sélectionner (${found.length})`}
          </label>
          {chosen.length > 0 && <>
            <select aria-label="Responsable des contrôles sélectionnés" value={target} onChange={(e) => setTarget(e.target.value)} className={`${FIELD} w-full sm:w-52`}>
              <option value="">Choisir une personne</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button type="button" className={`${PRIMARY_BUTTON} min-h-11 w-full sm:w-auto`} disabled={disabled || !target} onClick={() => void assign()}>Affecter</button>
          </>}
        </div>
      )}
      {found.length === 0 && <p className="mt-4 text-[13px] text-gray-700">{query.trim() ? 'Aucun contrôle ne correspond à votre recherche.' : filter === 'open' ? 'Tous ces contrôles ont un responsable.' : 'Aucun contrôle.'}</p>}
      <ul className="mt-2 divide-y divide-gray-200">
        {shown.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5">
            {canEdit && <input type="checkbox" className={CHECK} aria-label={`Sélectionner ${c.name}`} checked={picked.includes(c.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((id) => id !== c.id))} />}
            <div className="min-w-0 flex-1 basis-40 text-[13px]"><p className="font-medium text-gray-900">{c.name}</p><p className="text-gray-600">{c.code}, {c.domain}</p></div>
            <AuditorSelect label={c.name} people={people} value={holders.get(c.id) ?? null} currentName={names.get(holders.get(c.id) ?? '')} disabled={disabled || !canEdit} onChange={(a) => void onAssign([c.id], a)} />
          </li>
        ))}
      </ul>
      {shown.length < found.length && <button type="button" className={`${TEXT_LINK} mt-2 min-h-11`} onClick={() => setAll(true)}>Afficher les {found.length - shown.length} autres</button>}
    </section>
  )
}
