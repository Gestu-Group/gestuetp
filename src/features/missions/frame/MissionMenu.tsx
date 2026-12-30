import { useEffect, useRef, useState } from 'react'
import { CalendarDays, MoreHorizontal, Trash2 } from 'lucide-react'
import { useCabinetPermissions } from '../../../hooks/useCabinetPermissions'
import type { MissionDetail } from '../useMissionDetail'
import { MissionDeleteDialog } from './MissionDeleteDialog'

const ITEM = 'flex min-h-11 w-full items-center gap-2.5 px-4 text-left text-[13px] hover:bg-gray-50'

/** Actions sur la mission elle-même ; absent si la personne n'en a aucune. */
export function MissionMenu({ mission, onEditDate }: { mission: MissionDetail; onEditDate?: () => void }): JSX.Element | null {
  const { canDeleteMission } = useCabinetPermissions()
  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (e: MouseEvent): void => { if (e.target instanceof Node && !box.current?.contains(e.target)) setOpen(false) }
    const escape = (e: KeyboardEvent): void => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus() } }
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape) }
  }, [open])

  if (!canDeleteMission && !onEditDate) return null
  return (
    <div ref={box} className="relative shrink-0">
      <button ref={trigger} type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="Actions sur la mission"
        className="flex h-11 w-11 items-center justify-center rounded-lg border border-gray-400 text-gray-800 hover:bg-gray-50">
        <MoreHorizontal size={18} />
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-30 w-60 rounded-xl border border-gray-200 bg-white py-1.5 shadow-lg">
          {onEditDate && <button type="button" className={`${ITEM} text-gray-800`} onClick={() => { setOpen(false); onEditDate() }}><CalendarDays size={16} aria-hidden="true" /> Changer la date de fin</button>}
          {canDeleteMission && <button type="button" className={`${ITEM} text-red-700`} onClick={() => { setOpen(false); setDeleting(true) }}><Trash2 size={16} aria-hidden="true" /> Supprimer la mission</button>}
        </div>
      )}
      {deleting && <MissionDeleteDialog mission={mission} onClose={() => setDeleting(false)} />}
    </div>
  )
}
