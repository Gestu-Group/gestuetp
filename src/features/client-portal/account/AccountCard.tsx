import type { ReactNode } from 'react'

interface AccountCardProps {
  title: string
  description?: string
  children: ReactNode
}

/** Bloc de la page « Mon compte » ; chaque ligne du contenu gère sa propre marge. */
export function AccountCard({ title, description, children }: AccountCardProps): JSX.Element {
  return (
    <section aria-label={title} className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="border-b border-gray-200 px-4 py-4 md:px-6">
        <h2 className="text-[15px] font-semibold text-gray-900">{title}</h2>
        {description && <p className="mt-1 text-[13px] text-gray-600">{description}</p>}
      </div>
      {children}
    </section>
  )
}
