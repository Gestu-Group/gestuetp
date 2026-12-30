import { Bell } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { User } from '../../types/database.types'
import { GestuLockup } from '../../components/vault/VaultBrandPanel'
import { useBranding } from '../branding/useBranding'
import { Logo } from '../branding/Logo'
import { useNotifications } from '../notifications/useNotifications'
import { HubUserMenu } from './HubUserMenu'

interface HubTopBarProps {
  profile: User | null
  orgName: string | null
  onSignOut: () => void
}

/** Bandeau du Hub : marque, organisation, notifications et menu du compte. */
export function HubTopBar({ profile, orgName, onSignOut }: HubTopBarProps): JSX.Element {
  const { branding } = useBranding()

  return (
    <header className="flex min-h-16 shrink-0 items-center justify-between gap-2 bg-forest-900 px-4 py-2 text-white md:px-8">
      <div className="flex min-w-0 items-center gap-5">
        {branding ? <CabinetBrand name={branding.cabinet_name} hasLogo={Boolean(branding.logo_light_url || branding.logo_dark_url)} /> : <GestuLockup />}
        {!branding && orgName && (
          <span className="hidden min-w-0 truncate border-l border-white/35 pl-5 text-[14px] font-medium leading-5 text-white/85 md:block">{orgName}</span>
        )}
      </div>
      {!profile && (
        <button type="button" onClick={onSignOut} className="min-h-11 shrink-0 rounded-lg px-3 text-[14px] font-medium transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-gold-500">Se déconnecter</button>
      )}
      {profile && (
        <div className="flex shrink-0 items-center sm:gap-2">
          <NotificationsLink />
          <HubUserMenu profile={profile} orgName={orgName} onSignOut={onSignOut} />
        </div>
      )}
    </header>
  )
}

function CabinetBrand({ name, hasLogo }: { name: string; hasLogo: boolean }): JSX.Element {
  return hasLogo
    ? <Logo variant="dark" height={36} />
    : <span className="min-w-0 truncate text-[20px] font-bold leading-7">{name}</span>
}

function NotificationsLink(): JSX.Element {
  const { unreadCount } = useNotifications()
  const label = unreadCount === 0 ? 'Notifications' : `Notifications, ${unreadCount} non lue${unreadCount > 1 ? 's' : ''}`
  return (
    <Link to="/notifications" aria-label={label} className="relative grid h-11 w-11 place-items-center rounded-lg transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-gold-500">
      <Bell size={20} aria-hidden="true" />
      {unreadCount > 0 && (
        <span aria-hidden="true" className="absolute right-0 top-0.5 min-w-5 rounded-full bg-white px-1.5 text-center text-[12px] font-bold leading-5 text-forest-900">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </Link>
  )
}
