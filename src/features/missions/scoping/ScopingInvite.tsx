import { useMemo } from 'react'
import { useToast } from '../../../hooks/useToast'
import { useEdition } from '../../edition/EditionContext'
import { AssujettiInviteModal } from '../../regul/AssujettiInviteModal'
import { hasClientReviewPhase } from '../mission-constants'
import type { MissionDetail } from '../useMissionDetail'
import type { InvitePrefill } from './actors/ActorsPart'
import { PortalInviteModal } from './PortalInviteModal'

interface ScopingInviteProps {
  mission: MissionDetail
  prefill?: InvitePrefill
  /** Une personne invitée sans être dans les interlocuteurs y est ajoutée. */
  onContactCreated: (person: InvitePrefill) => void
  onClose: () => void
  onInvited: () => void
}

/** Invitation au portail : un assujetti est une organisation directe, un client a une fiche dans le cabinet. */
export function ScopingInvite({ mission, prefill, onContactCreated, onClose, onInvited }: ScopingInviteProps): JSX.Element {
  const toast = useToast()
  const { hasCapability } = useEdition()
  const missions = useMemo(() => [{ id: mission.id, name: mission.name, hasClientReview: hasClientReviewPhase(mission) }], [mission])
  const invited = (): void => { toast.success('Invitation envoyée'); onInvited() }
  if (hasCapability('supervision')) {
    return <AssujettiInviteModal entityOrgId={mission.client_id} entityName={mission.client?.name ?? ''} missions={missions} prefill={prefill} onClose={onClose} onSuccess={invited} />
  }
  return <PortalInviteModal missionId={mission.id} cabinetId={mission.cabinet_id} clientOrgId={mission.client_id} prefill={prefill} onContactCreated={onContactCreated} onClose={onClose} onSuccess={invited} />
}
