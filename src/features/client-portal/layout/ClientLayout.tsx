import { Outlet } from 'react-router-dom'
import { ClientSidebar } from './ClientSidebar'
import { ClientMobileBar } from './ClientMobileBar'
import { CrossCabinetBanner } from '../../branding/CrossCabinetBanner'

export function ClientLayout(): JSX.Element {
  return (
    <div className="flex h-dvh flex-col bg-page-bg md:flex-row">
      <ClientMobileBar />
      <ClientSidebar />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <CrossCabinetBanner />
        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
