import type { ReactNode } from 'react'

export function HubSection({ id, title, children }: { id: string; title: string; children: ReactNode }): JSX.Element {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <h2 id={id} className="text-[18px] font-semibold leading-6 text-gray-900">{title}</h2>
      {children}
    </section>
  )
}
