import { useBranding } from './useBranding'
import { effectiveSurface } from './surface'

/**
 * Pied de page "Powered by Gëstu" - obligatoire sur les écrans brandés.
 * Caché sur le domaine Gëstu (où branding est null).
 */
export function PoweredByGestu({ className = '' }: { className?: string }): JSX.Element | null {
  const { branding } = useBranding()
  if (!branding) return null
  const isLight = effectiveSurface(branding, 'login') === 'light'
  return (
    <div className={`text-center text-[10px] tracking-[0.4px] ${isLight ? 'text-gray-400' : 'text-white/35'} ${className}`}>
      Propulsé par <span className={`font-semibold ${isLight ? 'text-gray-600' : 'text-white/55'}`}>G&euml;stu</span>
    </div>
  )
}
