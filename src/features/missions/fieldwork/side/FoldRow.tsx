import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

export function FoldRow({ title, count, children }: { title: string; count: string | null; children: ReactNode }): JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <section>
      <h3>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-[13px] hover:bg-gray-50">
          <span className="min-w-0 flex-1 font-semibold text-gray-900">{title}</span>
          {count && <span className="text-gray-700">{count}</span>}
          <ChevronDown size={15} aria-hidden="true" className={`shrink-0 text-gray-600 ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      {open && <div className="px-4 pb-4">{children}</div>}
    </section>
  )
}
