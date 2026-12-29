import { Building2, Smartphone } from 'lucide-react'
import type { CSSProperties } from 'react'

/** Ce que l'accès garantit réellement, sur toutes les installations. */
export function AccessPromises({ className = '', style }: { className?: string; style?: CSSProperties }): JSX.Element {
  return (
    <ul className={`flex flex-wrap gap-x-8 gap-y-3 text-[14px] leading-5 ${className}`} style={style}>
      <li className="flex items-center gap-3"><Smartphone size={20} aria-hidden="true" />Connexion en deux étapes</li>
      <li className="flex items-center gap-3"><Building2 size={20} aria-hidden="true" />Accès propre à chaque organisation</li>
    </ul>
  )
}
