import type { ReactNode } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { LINK_CLASS } from '../../components/vault/authFieldStyles'
import { AuthLayout } from './layout/AuthLayout'

/**
 * Compte désactivé : les données lui sont déjà fermées par la base. On le dit clairement,
 * une fois le mot de passe accepté, au lieu d'ouvrir une application vide.
 */
export function AccountStatusGate({ children }: { children: ReactNode }): JSX.Element {
  const { session, profile, signOut } = useAuth()
  if (!session || !profile || profile.is_active !== false) return <>{children}</>

  return (
    <AuthLayout title="Votre compte est désactivé" subtitle="Vous ne pouvez plus accéder à cet espace.">
      <div>
        <p className="text-[16px] leading-6 text-gray-700">
          Pour le réactiver, contactez l&apos;administrateur de votre organisation ou la personne qui vous a invité.
        </p>
        <button type="button" onClick={() => { void signOut() }} className={`${LINK_CLASS} mt-4`}>Utiliser un autre compte</button>
      </div>
    </AuthLayout>
  )
}
