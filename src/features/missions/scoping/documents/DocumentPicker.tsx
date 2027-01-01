import { useState } from 'react'
import { Search, Star } from 'lucide-react'
import { PRIMARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { DOCUMENT_RESPONSE_DAYS_DEFAULT } from '../../../../lib/constants'
import { plural } from '../../../../lib/plural'
import { CARD, CARD_TITLE, TEXT_LINK } from '../../frame/frameStyles'
import { ResponseDaysSelect } from '../../ResponseDaysSelect'
import { CHECK } from '../formStyles'
import { matchesDocument, type CatalogDocument } from './documentCatalog'

interface DocumentPickerProps {
  /** Documents du périmètre pas encore demandés. */
  documents: CatalogDocument[]
  isEssential: (d: CatalogDocument) => boolean
  onToggleEssential: (d: CatalogDocument) => void
  savingEssential: boolean
  requesting: boolean
  showPortal: boolean
  onRequest: (ids: string[], days: number) => Promise<boolean>
}

const FIRST = 12

/** Choix des documents à demander : les essentiels d'abord, puis tout le référentiel. */
export function DocumentPicker({ documents, isEssential, onToggleEssential, savingEssential, requesting, showPortal, onRequest }: DocumentPickerProps): JSX.Element {
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  const [days, setDays] = useState<number>(DOCUMENT_RESPONSE_DAYS_DEFAULT)
  const essentials = documents.filter(isEssential)
  const searching = query.trim() !== ''
  const matching = searching ? documents.filter((d) => matchesDocument(d, query)) : [...essentials, ...documents.filter((d) => !isEssential(d))]
  const shown = all ? matching : matching.slice(0, Math.max(FIRST, searching ? FIRST : essentials.length))
  const chosen = documents.filter((d) => picked.has(d.name))
  const toggle = (name: string): void => setPicked((p) => { const next = new Set(p); if (!next.delete(name)) next.add(name); return next })

  const send = async (): Promise<void> => {
    if (await onRequest(chosen.flatMap((d) => d.ids), days)) setPicked(new Set())
  }

  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>{showPortal ? 'Demander des documents' : 'Documents à rassembler'}</h2>
      <p className="mt-1 text-[13px] text-gray-700">Les documents essentiels sont en tête. L&rsquo;étoile permet d&rsquo;en ajouter ou d&rsquo;en retirer.</p>
      <div className="relative mt-3">
        <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
        <input type="text" aria-label="Chercher un document" placeholder="Chercher un document ou un contrôle" value={query} onChange={(e) => { setQuery(e.target.value); setAll(false) }} className="min-h-11 w-full rounded-lg border border-gray-400 pl-9 pr-3 text-sm" />
      </div>
      {essentials.length > 0 && !searching && <button type="button" className={`${TEXT_LINK} mt-2 min-h-11`} onClick={() => setPicked(new Set([...picked, ...essentials.map((d) => d.name)]))}>{essentials.length === 1 ? 'Cocher le document essentiel' : `Cocher les ${essentials.length} documents essentiels`}</button>}
      {shown.length === 0 && <p className="mt-3 text-[13px] text-gray-700">{searching ? `Aucun document ne correspond à « ${query} ».` : 'Tous les documents du référentiel sont déjà demandés.'}</p>}
      <ul className="mt-1 divide-y divide-gray-200">
        {shown.map((d) => {
          const essential = isEssential(d)
          return (
            <li key={d.name} className="flex items-start gap-2 py-1">
              <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-3 py-2 text-[13px]">
                <input type="checkbox" className={CHECK} checked={picked.has(d.name)} onChange={() => toggle(d.name)} />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="block font-semibold text-gray-900">{d.name}</span>
                  {d.description && <span className="block text-gray-700">{d.description}</span>}
                  <span className="block text-gray-600">{d.domain}. {d.controls.length > 3 ? `Sert à ${d.controls.length} contrôles` : `Pour ${d.controls.join(', ')}`}</span>
                </span>
              </label>
              <button type="button" aria-pressed={essential} aria-label={`Document essentiel : ${d.name}`} disabled={savingEssential} onClick={() => onToggleEssential(d)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gold-600 hover:bg-gold-50 disabled:opacity-60">
                <Star size={18} aria-hidden="true" fill={essential ? 'currentColor' : 'none'} />
              </button>
            </li>
          )
        })}
      </ul>
      {shown.length < matching.length && <button type="button" className={`${TEXT_LINK} mt-2 min-h-11`} onClick={() => setAll(true)}>Afficher les {matching.length - shown.length} autres</button>}
      <div className="sticky bottom-0 -mx-5 -mb-5 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-gray-200 bg-white px-5 py-3">
        <ResponseDaysSelect value={days} disabled={requesting} onChange={setDays} />
        <button type="button" className={`${PRIMARY_BUTTON} min-h-11 w-full sm:w-auto`} disabled={requesting || chosen.length === 0} onClick={() => void send()}>{requesting ? 'Envoi...' : chosen.length > 0 ? `Demander ${plural(chosen.length, 'document', 'documents')}` : 'Demander les documents cochés'}</button>
      </div>
    </section>
  )
}
