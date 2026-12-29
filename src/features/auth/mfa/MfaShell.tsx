import type { ReactNode } from 'react'
import { FullscreenLoader } from '../../../components/FullscreenLoader'
import { LINK_CLASS } from '../../../components/vault/authFieldStyles'
import { useAuth } from '../../../hooks/useAuth'
import { AccountLine } from '../layout/AccountLine'
import { AuthLayout } from '../layout/AuthLayout'

// Coquille des étapes MFA (enrôlement, challenge), en continuité avec la connexion.

export function MfaShell({ title, subtitle, steps, leaveLabel = 'Utiliser un autre compte', children }: {
  title: string
  subtitle?: string
  steps?: ReactNode
  leaveLabel?: string
  children: ReactNode
}): JSX.Element {
  const { profile, session, signOut } = useAuth()
  const account = profile?.email ?? session?.user?.email ?? null
  return (
    <AuthLayout title={title} subtitle={subtitle} steps={steps}>
      {account && <AccountLine email={account} />}
      <div>
        {children}
        <button type="button" onClick={() => { void signOut() }} className={`mt-2 ${LINK_CLASS}`}>{leaveLabel}</button>
      </div>
    </AuthLayout>
  )
}

// Loader plein écran adaptatif (surface claire/sombre selon le branding cabinet).
export function MfaLoader(): JSX.Element {
  return <FullscreenLoader />
}
