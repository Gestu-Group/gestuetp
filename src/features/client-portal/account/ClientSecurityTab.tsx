import { DevicesCard } from './DevicesCard'
import { PasswordCard } from './PasswordCard'
import { SessionCard } from './SessionCard'

export function ClientSecurityTab(): JSX.Element {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <PasswordCard />
        <SessionCard />
      </div>
      <DevicesCard />
    </div>
  )
}
