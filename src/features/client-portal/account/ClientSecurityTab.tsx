import { DevicesCard } from './DevicesCard'
import { PasswordCard } from './PasswordCard'
import { SessionCard } from './SessionCard'

export function ClientSecurityTab(): JSX.Element {
  return (
    <div className="space-y-4">
      <PasswordCard />
      <DevicesCard />
      <SessionCard />
    </div>
  )
}
