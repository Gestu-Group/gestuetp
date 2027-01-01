import { useState } from 'react'
import { CHECK, HINT, INPUT, LABEL } from '../scoping/formStyles'
import type { PlanFinding, PlanItem } from './planModel'

interface FindingPickerProps { item: PlanItem; items: PlanItem[]; chosen: Set<string>; onChange: (next: Set<string>) => void }

const textOf = (f: PlanFinding): string => `${f.control_code ?? ''} ${f.control_name ?? ''} ${f.description ?? ''}`
const fold = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Écarts couverts par l'action. En choisir un autre le retire de l'action où il était. */
export function FindingPicker({ item, items, chosen, onChange }: FindingPickerProps): JSX.Element {
  const [search, setSearch] = useState('')
  const q = fold(search.trim())
  const own = new Set(item.findings.map((f) => f.id))
  const others = items.filter((i) => i.id !== item.id).flatMap((i) => i.findings.map((f) => ({ ...f, from: i.title })))
  // Un écart coché reste visible, même si la recherche change.
  const found = others.filter((f) => chosen.has(f.id) || (q.length > 1 && fold(textOf(f)).includes(q)))
  const toggle = (id: string, on: boolean): void => {
    const next = new Set(chosen)
    if (on) next.add(id); else next.delete(id)
    onChange(next)
  }
  const row = (f: PlanFinding, from?: string): JSX.Element => (
    <li key={f.id}>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 p-3 text-[13px] [overflow-wrap:anywhere]">
        <input type="checkbox" className={CHECK} checked={chosen.has(f.id)} onChange={(e) => toggle(f.id, e.target.checked)} />
        <span><span className="block font-semibold text-gray-900">{f.control_code} {f.control_name}</span>{f.description && <span className="line-clamp-2 text-gray-700">{f.description}</span>}{from && <span className="block text-gray-700">Vient de : {from}</span>}</span>
      </label>
    </li>
  )
  return (
    <fieldset className="min-w-0">
      <legend className={LABEL}>Écarts couverts par cette action</legend>
      <ul className="mt-1.5 max-h-52 divide-y divide-gray-200 overflow-y-auto rounded-lg border border-gray-300">{item.findings.map((f) => row(f))}</ul>
      {others.length > 0 && (
        <>
          <label htmlFor="finding-search" className="mt-3 block text-[13px] font-semibold text-gray-900">Regrouper un autre écart</label>
          <input id="finding-search" type="search" placeholder="Code, contrôle ou constat" value={search} onChange={(e) => setSearch(e.target.value)} className={INPUT} />
          {found.length > 0 && <ul className="mt-1.5 max-h-52 divide-y divide-gray-200 overflow-y-auto rounded-lg border border-gray-300">{found.map(({ from, ...f }) => row(f, from))}</ul>}
          {q.length > 1 && found.length === 0 && <p className={`${HINT} mt-1`}>Aucun autre écart ne correspond.</p>}
        </>
      )}
      {[...own].some((id) => !chosen.has(id)) && <p className={`${HINT} mt-2`}>Un écart décoché retrouve sa propre action.</p>}
    </fieldset>
  )
}
