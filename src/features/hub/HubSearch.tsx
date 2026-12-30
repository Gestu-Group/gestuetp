import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useEdition } from '../edition/EditionContext'
import { useVocab } from '../edition/useVocab'
import { HubSearchPanel, optionId } from './HubSearchPanel'
import type { SearchRow } from './HubSearchPanel'
import { spaceText } from './spaceLook'
import { MIN_CHARS, useHubSearch } from './useHubSearch'
import type { SearchHit } from './useHubSearch'
import type { HubSpace } from './useHubSpaces'

/** Recherche du Hub : espaces, missions, clients ou assujettis. Raccourci : ⌘K ou Ctrl+K. */
export function HubSearch({ spaces }: { spaces: HubSpace[] }): JSX.Element {
  const navigate = useNavigate()
  const vocab = useVocab()
  const { hasCapability } = useEdition()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const { missions, clients, entities, loading, error, retry } = useHubSearch(query)
  const q = query.trim()

  const rows = useMemo<SearchRow[]>(() => {
    if (q.length < MIN_CHARS) return []
    const low = q.toLowerCase()
    const group = (name: string, base: string, hits: SearchHit[]): SearchRow[] =>
      hits.map((h) => ({ key: `${base}-${h.id}`, group: name, label: h.label, detail: h.detail, to: `${base}/${h.id}` }))
    return [
      ...spaces.filter((s) => s.name.toLowerCase().includes(low) || spaceText(s).toLowerCase().includes(low))
        .map((s) => ({ key: s.name, group: 'Espaces', label: s.name, detail: spaceText(s), to: s.to })),
      ...group(vocab.missionTerm, vocab.missionRouteBase, missions),
      ...group('Clients', '/clients', clients),
      ...group(vocab.entitiesTitle, vocab.entityRouteBase, entities),
    ]
  }, [q, spaces, missions, clients, entities, vocab])

  useEffect(() => { setActive(0) }, [q])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); inputRef.current?.focus() }
    }
    const onDown = (e: MouseEvent): void => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false) // la cible d'un clic est toujours un nœud
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [])

  const shown = open && q.length >= MIN_CHARS
  const current = Math.min(active, rows.length - 1)

  const activeId = shown && rows.length > 0 ? optionId(rows[current].key) : undefined

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  const onKeyDown = (e: ReactKeyboardEvent): void => {
    if (e.key === 'Escape') { setOpen(false); return }
    if (!shown || rows.length === 0) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((current + 1) % rows.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((current - 1 + rows.length) % rows.length) }
    else if (e.key === 'Enter') { e.preventDefault(); navigate(rows[current].to) }
  }

  const who = hasCapability('supervision') ? vocab.entityPlural : hasCapability('client_portal') ? 'clients' : null
  const what = vocab.missionTerm.toLowerCase()

  return (
    <div
      ref={boxRef}
      className="relative w-full max-w-[640px]"
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
    >
      <label htmlFor="hub-recherche" className="sr-only">Rechercher</label>
      <div className="flex min-h-12 items-center gap-3 rounded-[10px] border border-gray-500 bg-white px-4 text-gray-600 focus-within:outline-2 focus-within:-outline-offset-1 focus-within:outline-forest-500">
        <Search size={18} aria-hidden="true" className="shrink-0" />
        <input
          ref={inputRef}
          id="hub-recherche"
          type="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          role="combobox"
          autoComplete="off"
          aria-expanded={shown}
          aria-controls="hub-resultats"
          aria-activedescendant={activeId}
          placeholder={who ? `Rechercher ${what} et ${who}` : `Rechercher ${what}`}
          className="h-11 min-w-0 flex-1 border-0 bg-transparent p-0 text-[16px] text-gray-900 shadow-none outline-none text-ellipsis placeholder:text-gray-600! focus:border-0 focus:shadow-none focus:outline-none"
        />
      </div>
      {shown && (
        <HubSearchPanel query={q} rows={rows} current={current} loading={loading} error={error} onRetry={retry} onHover={setActive} />
      )}
    </div>
  )
}
