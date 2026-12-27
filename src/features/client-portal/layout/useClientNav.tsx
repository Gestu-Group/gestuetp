import type { ReactNode } from 'react'
import { AlertTriangle, Bell, ClipboardList, LayoutDashboard, LifeBuoy, Paperclip } from 'lucide-react'
import { useCapability } from '../../edition/EditionContext'

export interface ClientNavItem { to: string; label: string; icon: ReactNode; end: boolean }

/** Rubriques du portail, communes au menu de l'ordinateur et à celui du téléphone. */
export function useClientNav(): ClientNavItem[] {
  const hasIncidents = useCapability('incidents')
  return [
    { to: '/client', label: 'Accueil', icon: <LayoutDashboard size={16} />, end: true },
    { to: '/client/missions', label: 'Mes missions', icon: <ClipboardList size={16} />, end: false },
    ...(hasIncidents ? [{ to: '/client/incidents', label: 'Incidents', icon: <AlertTriangle size={16} />, end: false }] : []),
    { to: '/client/documents', label: 'Documents', icon: <Paperclip size={16} />, end: false },
    { to: '/client/notifications', label: 'Notifications', icon: <Bell size={16} />, end: false },
    { to: '/client/aide', label: 'Aide', icon: <LifeBuoy size={16} />, end: false },
  ]
}
