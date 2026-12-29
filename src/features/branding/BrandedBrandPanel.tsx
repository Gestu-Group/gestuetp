import { AccessPromises } from '../../components/vault/AccessPromises'
import { useBranding } from './useBranding'
import { Logo } from './Logo'
import { effectiveSurface } from './surface'

/**
 * Panneau de marque du cabinet sur les écrans d'accès, à ses couleurs et à son logo.
 * Suit la polarité de surface choisie pour que le logo soit posé tel quel.
 * Rien sur le domaine Gëstu : VaultBrandPanel prend le relais.
 */
export function BrandedBrandPanel(): JSX.Element | null {
  const { branding } = useBranding()
  if (!branding) return null

  const isLight = effectiveSurface(branding, 'login') === 'light'
  const background = isLight
    ? 'linear-gradient(160deg, #FFFFFF 0%, color-mix(in srgb, var(--brand-primary) 10%, #FFFFFF) 100%)'
    : 'linear-gradient(160deg, color-mix(in srgb, var(--brand-primary) 82%, #000) 0%, var(--brand-primary) 55%, color-mix(in srgb, var(--brand-primary) 68%, #000) 100%)'
  const muted = isLight ? '#4B5563' : 'rgba(255,255,255,0.85)'
  const hasLogo = Boolean(branding.logo_light_url || (!isLight && branding.logo_dark_url))

  return (
    <section
      aria-label="Présentation"
      className={`sticky top-0 hidden h-[100dvh] w-[52%] shrink-0 flex-col justify-between gap-12 px-16 py-14 lg:flex ${isLight ? 'border-r border-gray-200' : ''}`}
      style={{ background, color: isLight ? '#1A1A1A' : '#FFFFFF' }}
    >
      <div className="space-y-3">
        {hasLogo && <Logo variant={isLight ? 'light' : 'dark'} height={46} />}
        <p className="text-[20px] font-bold leading-7">{branding.cabinet_name}</p>
      </div>
      <div className="max-w-[480px]">
        <p className="text-balance text-[40px] font-semibold leading-[48px] tracking-[-0.02em]">
          Votre espace d&apos;audit et de conformité.
        </p>
        <p className="mt-5 text-[16px] leading-[26px]" style={{ color: muted }}>
          Retrouvez vos missions, vos documents et vos plans d&apos;action au même endroit.
        </p>
      </div>
      <AccessPromises style={{ color: muted }} />
    </section>
  )
}
