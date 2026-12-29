import type { ReactNode } from 'react'

interface HomeSectionProps {
  id: string
  title: string
  count?: number
  aside?: ReactNode
  children: ReactNode
}

/** Une partie de l'accueil ou du tableau de bord d'une mission. */
export function HomeSection({ id, title, count, aside, children }: HomeSectionProps): JSX.Element {
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="text-[16px] font-semibold text-gray-900">
          {title}{count ? <span className="font-medium text-gray-600"> ({count})</span> : null}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

export const CARD = 'rounded-xl border border-gray-200 bg-white'
