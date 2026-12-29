import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useDismissedTips } from '../../hooks/useDismissedTips'
import { isAccessPath } from '../auth/accessPaths'
import { useBranding } from '../branding/useBranding'
import { WELCOME_TIP } from './welcomeTip'
import { WelcomePage } from './WelcomePage'

/**
 * Page de bienvenue, montrée une fois à la place de l'application, juste après
 * l'activation du compte. Les comptes antérieurs à cette page en sont exclus (00236).
 */
export function OnboardingWelcome({ children }: { children: ReactNode }): JSX.Element {
  const { profile, aal } = useAuth()
  const { loading: brandingLoading } = useBranding()
  const { isDismissed, dismiss, loading } = useDismissedTips()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  const hidden = !profile || aal?.current !== 'aal2' || loading || brandingLoading || isDismissed(WELCOME_TIP) || isAccessPath(pathname)
  if (hidden) return <>{children}</>

  return (
    <WelcomePage profile={profile} onContinue={(to) => {
      void dismiss(WELCOME_TIP)
      if (to) navigate(to)
    }} />
  )
}
