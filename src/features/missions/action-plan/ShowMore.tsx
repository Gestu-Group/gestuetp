import { useState, type ReactNode } from 'react'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'

const SHOWN = 8

/** Longue liste : les premières lignes, puis le reste à la demande. */
export function ShowMore<T>({ items, children }: { items: T[]; children: (item: T) => ReactNode }): JSX.Element {
  const [all, setAll] = useState(false)
  const hidden = items.length - SHOWN
  // Une ou deux lignes cachées ne valent pas un bouton.
  const cut = !all && hidden > 2
  return (
    <>
      <ul className="divide-y divide-gray-200">{(cut ? items.slice(0, SHOWN) : items).map(children)}</ul>
      {cut && <button type="button" className={`${SECONDARY_BUTTON} mt-3 min-h-11 w-full`} onClick={() => setAll(true)}>Voir les {hidden} autres</button>}
    </>
  )
}
