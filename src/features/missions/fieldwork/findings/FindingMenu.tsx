import { useEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'

export interface MenuAction { label: string; danger?: boolean; onClick: () => void }

export function FindingMenu({ label, actions }: { label: string; actions: MenuAction[] }): JSX.Element {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent): void => { if (e.target instanceof Node && !box.current?.contains(e.target)) setOpen(false) }
    const escape = (e: KeyboardEvent): void => { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [open])

  return (
    <div ref={box} className="relative">
      <button ref={button} type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)} className="grid h-11 w-11 place-items-center rounded-lg border border-gray-400 bg-white text-gray-800 hover:bg-gray-50"><MoreHorizontal size={18} aria-hidden="true" /></button>
      {open && (
        <ul className="absolute right-0 top-12 z-20 w-72 rounded-lg border border-gray-200 bg-white p-1 shadow-lg">
          {actions.map((a) => (
            <li key={a.label}><button type="button" onClick={() => { setOpen(false); a.onClick() }} className={`min-h-10 w-full rounded-md px-3 text-left text-[13px] hover:bg-gray-100 ${a.danger ? 'text-red-700' : 'text-gray-900'}`}>{a.label}</button></li>
          ))}
        </ul>
      )}
    </div>
  )
}
