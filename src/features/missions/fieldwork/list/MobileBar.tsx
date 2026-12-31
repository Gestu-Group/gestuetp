import { ChevronLeft, ChevronRight, List } from 'lucide-react'
import type { WorkItem } from '../fieldworkModel'

interface MobileBarProps { items: WorkItem[]; currentId: string; open: boolean; onToggle: () => void; onOpen: (controlId: string) => void }

const BUTTON = 'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 text-sm font-semibold text-gray-900 disabled:text-gray-400'

/** Petits écrans : un contrôle à la fois, la liste sur demande. */
export function MobileBar({ items, currentId, open, onToggle, onOpen }: MobileBarProps): JSX.Element {
  const at = items.findIndex((i) => i.controlId === currentId)
  return (
    <nav aria-label="Contrôles" className="flex items-stretch divide-x divide-gray-200 rounded-xl border border-gray-200 bg-white xl:hidden">
      <button type="button" className={BUTTON} aria-label="Contrôle précédent" disabled={at <= 0} onClick={() => onOpen(items[at - 1].controlId)}><ChevronLeft size={18} aria-hidden="true" /></button>
      <button type="button" className={`${BUTTON} flex-1`} aria-expanded={open} onClick={onToggle}><List size={17} aria-hidden="true" /> Liste, {at + 1} sur {items.length}</button>
      <button type="button" className={BUTTON} aria-label="Contrôle suivant" disabled={at >= items.length - 1} onClick={() => onOpen(items[at + 1].controlId)}><ChevronRight size={18} aria-hidden="true" /></button>
    </nav>
  )
}
