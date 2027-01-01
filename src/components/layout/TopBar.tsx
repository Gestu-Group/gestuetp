import { Menu } from 'lucide-react'
import { NotificationBell } from '../../features/notifications/NotificationBell'
import type { UseNotificationsResult } from '../../features/notifications/useNotifications'
import { Breadcrumb } from './Breadcrumb'

interface TopBarProps {
  onMenuToggle: () => void
  /** Notifications remontées par AppLayout (une seule instance partagée avec la Sidebar). */
  notifications: UseNotificationsResult
}

export function TopBar({ onMenuToggle, notifications }: TopBarProps): JSX.Element {
  return (
    <header className="flex h-14 items-center border-b border-gray-200 bg-white px-4 lg:px-6">
      <button onClick={onMenuToggle} className="rounded-lg p-2 text-gray-500 hover:bg-forest-50 lg:hidden" aria-label="Menu">
        <Menu size={20} />
      </button>
      <div className="hidden lg:block"><Breadcrumb /></div>
      <div className="flex-1" />
      <NotificationBell notifications={notifications} allPath="/notifications" />
    </header>
  )
}
