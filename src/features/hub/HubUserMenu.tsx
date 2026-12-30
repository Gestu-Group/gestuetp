import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronDown, LogOut, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { User } from '../../types/database.types'
import { accountMenuGroups } from '../../components/layout/accountMenu'
import { useCabinetPermissions } from '../../hooks/useCabinetPermissions'
import { useBranding } from '../branding/useBranding'
import { useEdition } from '../edition/EditionContext'
import { useMyRoleNames } from './useMyRoleNames'

interface HubUserMenuProps {
  profile: User
  orgName: string | null
  onSignOut: () => void
}

const ROW = 'flex min-h-11 w-full items-center gap-3 px-4 text-left text-[14px] font-medium leading-5 text-gray-700 -outline-offset-2 transition-colors hover:bg-forest-50'

/** Compte, organisation selon les droits, aide, console de Gëstu et déconnexion. */
export function HubUserMenu({ profile, orgName, onSignOut }: HubUserMenuProps): JSX.Element {
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const { canManageMembers, canEditOrganization, canManageRoles } = useCabinetPermissions()
  const { hasCapability } = useEdition()
  const { branding } = useBranding()
  const roles = useMyRoleNames(profile.id)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false) // la cible d'un clic est toujours un nœud
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const fullName = `${profile.first_name} ${profile.last_name}`
  const identity = [roles.join(', '), orgName].filter(Boolean).join(', ')
  // Les notifications ont déjà leur bouton, juste à côté.
  const items = accountMenuGroups({ canManageMembers, canEditOrganization, canManageRoles, supervises: hasCapability('supervision') })
    .flatMap((g) => g.items).filter((i) => i.to !== '/notifications')

  return (
    <div
      ref={boxRef}
      className="relative"
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="hub-menu-compte"
        aria-label={`Menu du compte, ${fullName}`}
        className="flex min-h-11 items-center gap-2.5 rounded-lg px-1.5 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-gold-500"
      >
        <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-white text-[12px] font-bold text-forest-900">
          {profile.first_name.charAt(0)}{profile.last_name.charAt(0)}
        </span>
        <span aria-hidden="true" className="hidden max-w-48 truncate text-[14px] font-medium leading-5 md:block">{fullName}</span>
        <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div id="hub-menu-compte" className="absolute right-0 top-[calc(100%+4px)] z-30 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-gray-200 bg-white py-2 shadow-xl">
          <div className="border-b border-gray-200 px-4 pb-3 pt-2">
            <p className="text-[14px] font-semibold leading-5 text-gray-900 [overflow-wrap:anywhere]">{fullName}</p>
            {identity && <p className="text-[13px] leading-[18px] text-gray-600">{identity}</p>}
          </div>
          <ul className="py-1">
            {items.map((i) => <MenuLink key={i.to} to={i.to} icon={i.icon}>{i.label}</MenuLink>)}
            {profile.is_platform_owner && !branding && (
              <MenuLink to="/admin" icon={<ShieldCheck size={20} strokeWidth={1.5} />}>Console super-admin</MenuLink>
            )}
          </ul>
          <div className="border-t border-gray-200 pt-1">
            <button type="button" onClick={onSignOut} className={ROW}>
              <LogOut size={20} strokeWidth={1.5} aria-hidden="true" />Se déconnecter
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function MenuLink({ to, icon, children }: { to: string; icon: ReactNode; children: ReactNode }): JSX.Element {
  return <li><Link to={to} className={ROW}><span aria-hidden="true">{icon}</span>{children}</Link></li>
}
