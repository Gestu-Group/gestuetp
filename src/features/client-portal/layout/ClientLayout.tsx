import { Outlet } from 'react-router-dom'
import { ClientSidebar } from './ClientSidebar'
import { ClientMobileBar } from './ClientMobileBar'
import { CrossCabinetBanner } from '../../branding/CrossCabinetBanner'
import { NotificationBell } from '../../notifications/NotificationBell'
import { useNotifications } from '../../notifications/useNotifications'

export function ClientLayout(): JSX.Element {
  // Une seule lecture pour la cloche de l'ordinateur et celle du téléphone.
  const notifications = useNotifications()
  return (
    <div className="flex h-dvh flex-col bg-page-bg md:flex-row">
      <ClientMobileBar notifications={notifications} />
      <ClientSidebar />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="hidden h-14 shrink-0 items-center justify-end border-b border-gray-200 bg-white px-6 md:flex">
          <NotificationBell notifications={notifications} allPath="/client/notifications" />
        </header>
        <CrossCabinetBanner />
        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
