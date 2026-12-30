import type { ReactNode } from 'react'
import { Inbox, LifeBuoy, UserCircle } from 'lucide-react'
import { BellIcon, OrganizationIcon } from '../icons/NavIcons'

export interface AccountMenuItem { to: string; label: string; icon: ReactNode }
export interface AccountMenuGroup { label: string; items: AccountMenuItem[] }

interface AccountMenuRights {
  canManageMembers: boolean
  canEditOrganization: boolean
  canManageRoles: boolean
  /** Un régulateur n'a pas la page des demandes de support. */
  supervises: boolean
}

const icon = { size: 20, strokeWidth: 1.5 } as const

/** Menu du compte, commun à la barre latérale et au Hub. */
export function accountMenuGroups({ canManageMembers, canEditOrganization, canManageRoles, supervises }: AccountMenuRights): AccountMenuGroup[] {
  return [
    { label: 'Compte', items: [
      { to: '/compte', label: 'Mon compte', icon: <UserCircle {...icon} /> },
      { to: '/notifications', label: 'Notifications', icon: <BellIcon /> },
    ] },
    ...(canManageMembers || canEditOrganization || canManageRoles ? [{ label: 'Organisation', items: [
      { to: '/organisation', label: 'Organisation', icon: <OrganizationIcon /> },
    ] }] : []),
    { label: 'Aide', items: [
      { to: '/aide', label: "Centre d'aide", icon: <LifeBuoy {...icon} /> },
      ...(canManageMembers && !supervises ? [{ to: '/demandes-support', label: 'Demandes support', icon: <Inbox {...icon} /> }] : []),
    ] },
  ]
}
