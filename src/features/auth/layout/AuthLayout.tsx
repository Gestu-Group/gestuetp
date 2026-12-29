import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { useBranding } from '../../branding/useBranding'
import { BrandedBrandPanel } from '../../branding/BrandedBrandPanel'
import { Logo } from '../../branding/Logo'
import { GestuLockup, VaultBrandPanel } from '../../../components/vault/VaultBrandPanel'
import { useSupportEmail } from './useSupportEmail'

interface AuthLayoutProps {
  title: string
  subtitle?: ReactNode
  /** Repère d'étapes, au-dessus du titre. */
  steps?: ReactNode
  children: ReactNode
}

/** Mise en page commune aux écrans d'accès : marque à gauche, contenu sur fond clair à droite. */
export function AuthLayout({ title, subtitle, steps, children }: AuthLayoutProps): JSX.Element {
  const { branding } = useBranding()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const shownTitle = useRef(title)

  // Changement d'étape sans changement de page : on l'annonce en déplaçant le focus sur le titre.
  useEffect(() => {
    if (shownTitle.current === title) return
    shownTitle.current = title
    headingRef.current?.focus()
  }, [title])

  return (
    <div className="flex min-h-[100dvh] bg-white">
      {branding ? <BrandedBrandPanel /> : <VaultBrandPanel />}
      <main className="flex min-w-0 flex-1 flex-col items-center px-6 py-8 lg:px-12 lg:py-14">
        <div className="flex w-full max-w-[400px] flex-1 flex-col gap-7 lg:justify-center">
          <div className="lg:hidden">
            {!branding && <GestuLockup />}
            {branding && (branding.logo_light_url
              ? <Logo variant="light" height={44} />
              : <p className="text-[20px] font-bold text-gray-900">{branding.cabinet_name}</p>)}
          </div>
          {steps}
          <div>
            <h1 ref={headingRef} tabIndex={-1} className="text-[28px] font-bold leading-9 tracking-[-0.02em] text-gray-900 outline-none">
              {title}
            </h1>
            {subtitle && <p className="mt-2 text-[16px] leading-6 text-gray-600">{subtitle}</p>}
          </div>
          {children}
        </div>
        <AuthFooter branded={branding !== null} />
      </main>
    </div>
  )
}

function AuthFooter({ branded }: { branded: boolean }): JSX.Element {
  const email = useSupportEmail()
  return (
    <footer className="w-full max-w-[400px] pt-8 text-[13px] leading-5 text-gray-600">
      <p>{branded ? 'Propulsé par Gëstu' : 'Accès réservé aux comptes autorisés.'}</p>
      <p className="mt-1">
        Besoin d&apos;aide&nbsp;?{' '}
        <a href={`mailto:${email}`} className="inline-block [overflow-wrap:anywhere] py-1 font-semibold text-forest-700 hover:text-forest-900">{email}</a>
      </p>
    </footer>
  )
}
