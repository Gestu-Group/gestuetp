import { AlertTriangle, FileText, Landmark, LayoutGrid, ShieldCheck, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { HubProduct } from '../../lib/hubProducts'

const LOOK: Record<string, { icon: LucideIcon; text: string }> = {
  Comply: { icon: ShieldCheck, text: "Missions d'audit, contrôles et rapports" },
  Regul: { icon: Landmark, text: 'Assujettis, contrôles et suivi des actions' },
  Risk: { icon: AlertTriangle, text: 'Risques, scénarios et plans de traitement' },
  Policy: { icon: FileText, text: 'Rédaction, validation et diffusion des politiques' },
  Vendor: { icon: Users, text: 'Fournisseurs, évaluations et échéances' },
}

/** Ce que l'on fait dans le module, sinon son intitulé du catalogue. */
export function spaceText(p: HubProduct): string {
  return LOOK[p.name]?.text ?? p.title
}

/** Encre claire ou sombre, celle qui contraste le plus avec la couleur du module. */
function inkOn(hex: string): string {
  const channel = (i: number): number => {
    const c = parseInt(hex.replace('#', '').slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4)
  return luminance > 0.179 ? '#1A1A1A' : '#FFFFFF'
}

export function SpaceIcon({ product, className = 'h-11 w-11' }: { product: HubProduct; className?: string }): JSX.Element {
  const Icon = LOOK[product.name]?.icon ?? LayoutGrid
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-[10px] ${className}`} style={{ background: product.color, color: inkOn(product.color) }}>
      <Icon size={24} />
    </span>
  )
}
