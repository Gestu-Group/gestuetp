import { Link, NavLink, useLocation } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '../../../hooks/useAuth'
import { useClientNav } from './useClientNav'
import { useClientSurface } from './useClientSurface'

/** Rubriques, accès au compte et déconnexion. `onNavigate` referme le menu du téléphone. */
export function ClientMenu({ onNavigate }: { onNavigate?: () => void }): JSX.Element {
  const items = useClientNav()
  const surface = useClientSurface()
  const { profile, signOut } = useAuth()
  const { pathname } = useLocation()
  const initials = profile ? `${profile.first_name.charAt(0)}${profile.last_name.charAt(0)}` : '?'
  const onAccount = pathname.startsWith('/client/compte')

  return (
    <>
      <nav aria-label="Portail" className="flex-1 overflow-y-auto py-2">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) => `relative flex min-h-11 items-center gap-2.5 px-5 text-[13px] transition-colors md:min-h-10 ${isActive ? surface.active : surface.idle}`}
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute bottom-0 left-0 top-0 w-[3px] bg-gold-500" />}
                <span className="flex w-5 justify-center" aria-hidden="true">{item.icon}</span>
                {item.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className={`flex items-center gap-1 border-t p-2 ${surface.border}`}>
        <Link
          to="/client/compte"
          onClick={onNavigate}
          aria-current={onAccount ? 'page' : undefined}
          className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-3 py-2 transition-colors ${onAccount ? surface.active : surface.idle}`}
        >
          <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold-500 text-xs font-bold text-forest-900">{initials}</span>
          <span className="min-w-0">
            <span className={`block truncate text-[12px] font-medium ${surface.ink}`}>{profile?.first_name} {profile?.last_name}</span>
            <span className="block text-[12px]">Mon compte</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => void signOut()}
          aria-label="Se déconnecter"
          title="Se déconnecter"
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${surface.idle}`}
        >
          <LogOut size={16} />
        </button>
      </div>
    </>
  )
}
