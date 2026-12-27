import type { CSSProperties } from 'react'
import { useBranding } from '../../branding/useBranding'
import { effectiveSurface } from '../../branding/surface'

export interface ClientSurface {
  isLight: boolean
  /** Fond du menu et de la barre du haut. */
  background: { className: string; style?: CSSProperties }
  ink: string
  muted: string
  border: string
  active: string
  idle: string
}

/**
 * Couleurs du menu du portail. Un cabinet en marque blanche claire a un menu clair, pour que
 * son logo à traits foncés s'y pose tel quel.
 */
export function useClientSurface(): ClientSurface {
  const { branding } = useBranding()
  if (branding != null && effectiveSurface(branding, 'portal') === 'light') {
    return {
      isLight: true,
      background: { className: '', style: { background: 'color-mix(in srgb, var(--brand-primary) 6%, #FFFFFF)' } },
      ink: 'text-gray-800', muted: 'text-gray-600', border: 'border-black/10',
      active: 'text-gray-900 bg-black/[0.06]', idle: 'text-gray-600 hover:text-gray-900 hover:bg-black/[0.04]',
    }
  }
  return {
    isLight: false,
    background: { className: 'bg-forest-900' },
    ink: 'text-white', muted: 'text-white/75', border: 'border-white/10',
    active: 'text-white bg-white/10', idle: 'text-white/75 hover:text-white hover:bg-white/5',
  }
}
