import { Building2, ClipboardCheck, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { RecentKind } from '../../lib/recentFiles'
import { HubSection } from './HubSection'
import type { RecentRow } from './useRecentFiles'

const ICON: Record<RecentKind, LucideIcon> = { mission: ClipboardCheck, client: Users, entity: Building2 }

export function HubRecent({ rows, error }: { rows: RecentRow[]; error: boolean }): JSX.Element {
  return (
    <HubSection id="hub-recents" title="Derniers dossiers ouverts">
      {error ? (
        <p role="status" className="rounded-xl border border-gray-200 bg-white px-5 py-4 text-[14px] leading-5 text-gray-700">
          Vos derniers dossiers ne se chargent pas. Vous les retrouvez dans vos espaces.
        </p>
      ) : (
        <ul className="divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 bg-white">
          {rows.map((row) => {
            const Icon = ICON[row.kind]
            return (
              <li key={row.key}>
                <Link to={row.to} className="flex min-h-16 items-center gap-4 px-5 py-3 -outline-offset-2 transition-colors hover:bg-forest-50">
                  <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-forest-50 text-forest-700"><Icon size={18} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold leading-5 text-gray-900 [overflow-wrap:anywhere]">{row.label}</span>
                    <span className="block text-[13px] leading-[18px] text-gray-600">{row.detail}</span>
                  </span>
                  <span className="hidden shrink-0 text-[13px] leading-[18px] text-gray-600 sm:block">{row.when}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </HubSection>
  )
}
