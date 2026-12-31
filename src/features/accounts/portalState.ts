import type { PortalUserState } from '../../types/database.types'

export const PORTAL_STATE: Record<PortalUserState, { label: string; tone: string }> = {
  none: { label: 'Sans accès', tone: 'bg-gray-100 text-gray-800' },
  invited: { label: 'Invitation en attente', tone: 'bg-gold-200 text-gray-900' },
  active: { label: 'Accès au portail', tone: 'bg-green-100 text-green-900' },
  suspended: { label: 'Compte archivé', tone: 'bg-gray-200 text-gray-900' },
}

/** Adresse laissée par un contact supprimé : son nom reste dans les dossiers, il ne se choisit plus. */
export const REMOVED_EMAIL = '%@compte-supprime.invalid'
export const isRemovedEmail = (email: string | null): boolean => email?.endsWith('@compte-supprime.invalid') ?? false
