import { useState } from 'react'
import { ROLE_LABELS } from '../mission-constants'
import { useReviewLabels } from '../../organization-settings/useReviewLabels'
import { useCabinetPermissions } from '../../../hooks/useCabinetPermissions'
import { CARD, CARD_TITLE, TEXT_LINK } from '../frame/frameStyles'
import type { MissionMemberRow } from '../useMissionDetail'
import { TeamManagementModal } from './TeamManagementModal'

interface TeamCardProps {
  missionId: string
  members: MissionMemberRow[]
  isPrivileged: boolean
  /** Contrôles évalués par personne ; vide quand la personne ne peut pas les voir. */
  work: Map<string, { evaluated: number; assigned: number }>
  onRefetch: () => void
}

const initials = (first: string, last: string): string => `${first.charAt(0)}${last.charAt(0)}`.toUpperCase()

export function TeamCard({ missionId, members, isPrivileged, work, onRefetch }: TeamCardProps): JSX.Element {
  const [managing, setManaging] = useState(false)
  const { lead, associate } = useReviewLabels()
  const { canAssignTeam } = useCabinetPermissions()
  const roleLabel = (role: string): string => role === 'lead_auditor' ? lead : role === 'associate' ? associate : (ROLE_LABELS[role] ?? role)

  return (
    <section className={CARD}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={CARD_TITLE}>Équipe</h2>
        {canAssignTeam && isPrivileged && <button type="button" className={TEXT_LINK} onClick={() => setManaging(true)}>Gérer l&rsquo;équipe</button>}
      </div>
      <ul className="mt-3 space-y-3">
        {members.map((m) => {
          const load = work.get(m.user_id)
          return (
            <li key={m.id} className="flex items-center gap-3">
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-700">{initials(m.user.first_name, m.user.last_name)}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-gray-900">{m.user.first_name} {m.user.last_name}</span>
                <span className="block text-[13px] text-gray-600">{roleLabel(m.role)}</span>
              </span>
              {load && <span className="shrink-0 text-right text-[13px] text-gray-700">{load.evaluated} sur {load.assigned} évalués</span>}
            </li>
          )
        })}
      </ul>
      {managing && <TeamManagementModal missionId={missionId} members={members} onClose={() => setManaging(false)} onRefetch={onRefetch} />}
    </section>
  )
}
