import { useState } from 'react'
import { ROLE_LABELS } from '../mission-constants'
import { useReviewLabels } from '../../organization-settings/useReviewLabels'
import { useCabinetPermissions } from '../../../hooks/useCabinetPermissions'
import { CARD, CARD_TITLE, TEXT_LINK } from '../frame/frameStyles'
import type { MissionDetail, MissionMemberRow } from '../useMissionDetail'
import type { MissionUserRole } from '../useMissionUserRole'
import { AssociateDialog } from './AssociateDialog'
import { TeamManagementModal } from './TeamManagementModal'

interface TeamCardProps {
  mission: MissionDetail
  members: MissionMemberRow[]
  role: MissionUserRole
  /** Contrôles évalués par personne ; vide quand la personne ne peut pas les voir. */
  work: Map<string, { evaluated: number; assigned: number }>
  onRefetch: () => void
}

const initials = (first: string, last: string): string => `${first.charAt(0)}${last.charAt(0)}`.toUpperCase()

export function TeamCard({ mission, members, role, work, onRefetch }: TeamCardProps): JSX.Element {
  const [managing, setManaging] = useState(false)
  const [replacing, setReplacing] = useState(false)
  const { lead, associate } = useReviewLabels()
  const { canAssignTeam } = useCabinetPermissions()
  const { isPrivileged } = role
  const associateGone = !mission.associate_user?.is_active
  // Même règle que set_mission_associate : le chef ne le remplace que s'il n'est plus disponible.
  const canReplace = (role.isAssociate || (role.isLead ? associateGone : canAssignTeam)) && (mission.status !== 'closure' || associateGone)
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
      {canReplace && (
        <div className="mt-4 border-t border-gray-200 pt-3">
          {associateGone && <p className="mb-1 text-[13px] text-gray-800">{mission.associate_id ? 'L’associé n’est plus disponible.' : 'Aucun associé n’est désigné.'} Sans lui, la mission ne peut pas être clôturée.</p>}
          <button type="button" className={TEXT_LINK} onClick={() => setReplacing(true)}>{mission.associate_id ? 'Remplacer l’associé' : 'Désigner un associé'}</button>
        </div>
      )}
      {replacing && <AssociateDialog mission={mission} label={associate} onClose={() => setReplacing(false)} onSaved={onRefetch} />}
      {managing && <TeamManagementModal missionId={mission.id} members={members} onClose={() => setManaging(false)} onRefetch={onRefetch} />}
    </section>
  )
}
