import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { CARD } from './HomeSection'

export function CalmCard({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <div role="status" className={`flex gap-4 p-5 ${CARD}`}>
      <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-forest-50 text-forest-700"><Check size={20} /></span>
      <div className="min-w-0">
        <p className="text-[14px] font-semibold text-gray-900">{title}</p>
        <p className="mt-1 text-[13px] leading-relaxed text-gray-700">{children}</p>
      </div>
    </div>
  )
}
