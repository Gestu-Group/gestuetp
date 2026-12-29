import type { ReactNode } from 'react'
import { FullscreenLoader } from '../../../components/FullscreenLoader'
import { LINK_CLASS } from '../../../components/vault/authFieldStyles'
import { useAuth } from '../../../hooks/useAuth'
import { AuthLayout } from '../layout/AuthLayout'

// Coquille des étapes MFA (enrôlement, challenge), en continuité avec la connexion.

export function MfaShell({ title, subtitle, children }: {
  title: string
  subtitle?: string
  children: ReactNode
}): JSX.Element {
  const { profile, session, signOut } = useAuth()
  const account = profile?.email ?? session?.user?.email ?? null
  return (
    <AuthLayout title={title} subtitle={subtitle}>
      {account && (
        <p className="[overflow-wrap:anywhere] rounded-[10px] bg-gray-100 px-4 py-3 text-[14px] leading-5 text-gray-700">
          Compte&nbsp;: <strong className="font-semibold">{account}</strong>
        </p>
      )}
      <div>
        {children}
        <button type="button" onClick={() => { void signOut() }} className={LINK_CLASS}>Utiliser un autre compte</button>
      </div>
    </AuthLayout>
  )
}

// Loader plein écran adaptatif (surface claire/sombre selon le branding cabinet).
export function MfaLoader(): JSX.Element {
  return <FullscreenLoader />
}
