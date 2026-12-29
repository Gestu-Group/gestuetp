import { useEffect, useRef } from 'react'
import { CircleCheck } from 'lucide-react'
import type { User } from '../../types/database.types'
import { FullscreenLoader } from '../../components/FullscreenLoader'
import { GestuLockup } from '../../components/vault/VaultBrandPanel'
import { CTA_CLASS, LINK_CLASS } from '../../components/vault/authFieldStyles'
import { Logo } from '../branding/Logo'
import { effectiveSurface } from '../branding/surface'
import { useBranding } from '../branding/useBranding'
import { useWelcomeContent } from './useWelcomeContent'

function BrandHeader(): JSX.Element {
  const { branding } = useBranding()
  const light = branding !== null && effectiveSurface(branding, 'login') === 'light'
  const hasLogo = Boolean(branding?.logo_light_url || (!light && branding?.logo_dark_url))
  return (
    <header className={`px-6 py-4 lg:px-12 ${light ? 'border-b border-gray-200 bg-white text-gray-900' : 'bg-forest-900 text-white'}`}>
      {!branding ? <GestuLockup /> : hasLogo ? <Logo variant={light ? 'light' : 'dark'} height={40} /> : <p className="text-[20px] font-bold leading-10">{branding.cabinet_name}</p>}
    </header>
  )
}

/** Fin de l'activation du compte : confirme l'accès et dit par où commencer. */
export function WelcomePage({ profile, onContinue }: { profile: User; onContinue: (to?: string) => void }): JSX.Element {
  const content = useWelcomeContent(profile)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const ready = content !== null
  useEffect(() => { if (ready) headingRef.current?.focus() }, [ready])
  if (!content) return <FullscreenLoader />

  const { intro, heading, steps, cta } = content
  return (
    <div className="flex min-h-[100dvh] flex-col bg-page-bg">
      <BrandHeader />
      <main className="grid flex-1 content-start items-center gap-8 px-6 py-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:content-center lg:gap-16 lg:px-12 lg:py-12">
        <div>
          <p className="flex items-center gap-2 text-[14px] font-semibold leading-5 text-emerald-700">
            <CircleCheck size={18} aria-hidden="true" className="shrink-0" />Votre compte est activé et protégé
          </p>
          <h1 ref={headingRef} tabIndex={-1} className="mt-3 text-balance text-[28px] font-bold leading-9 tracking-[-0.02em] text-gray-900 outline-none [overflow-wrap:anywhere] lg:text-[36px] lg:leading-[44px]">
            Bienvenue{profile.first_name ? `, ${profile.first_name}` : ''}
          </h1>
          <p className="mt-3 text-pretty text-[16px] leading-6 text-gray-700 [overflow-wrap:anywhere] lg:text-[18px] lg:leading-7">{intro}</p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2">
            <button type="button" className={`${CTA_CLASS} sm:w-auto!`} onClick={() => onContinue(cta.to)}>{cta.label}</button>
            {cta.to && <button type="button" className={LINK_CLASS} onClick={() => onContinue()}>Aller à mon espace</button>}
          </div>
        </div>
        <section aria-labelledby="bienvenue-suite" className="rounded-xl border border-gray-200 bg-white p-5 lg:p-7">
          <h2 id="bienvenue-suite" className="text-[18px] font-semibold leading-6 text-gray-900">{heading}</h2>
          <ol className="mt-5 space-y-5">
            {steps.map((step, i) => (
              <li key={step.title} className="flex gap-3.5">
                <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-forest-50 text-[14px] font-bold text-forest-900">{i + 1}</span>
                <div className="min-w-0">
                  <p className="text-[16px] font-semibold leading-6 text-gray-900">{step.title}</p>
                  <p className="text-[14px] leading-[21px] text-gray-600">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 border-t border-gray-200 pt-5 text-[14px] leading-[21px] text-gray-700">
            <strong>Conseil&nbsp;:</strong> ajoutez un second appareil dans Mon compte, onglet Sécurité. Vous garderez l&apos;accès si vous perdez votre téléphone.
          </p>
        </section>
      </main>
    </div>
  )
}
