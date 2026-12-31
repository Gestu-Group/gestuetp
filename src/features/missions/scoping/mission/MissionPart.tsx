import { LoadingSpinner } from '../../../../components/ui/LoadingSpinner'
import type { MissionScope } from '../../../../types/database.types'
import type { MissionDetail } from '../../useMissionDetail'
import { MissionScopeForm } from './MissionScopeForm'
import { useClientLists } from './useClientLists'

export interface MissionPartProps {
  mission: MissionDetail
  visible: boolean
  scope: MissionScope | null
  onSaved: () => void
  onContinue: () => void
  /** Absent si la question ne peut plus être posée au client. */
  onAskClient?: () => void
}

/** Partie « Mission » du cadrage. Le formulaire attend la fiche du client, qui le préremplit. */
export function MissionPart(props: MissionPartProps): JSX.Element {
  const { lists, unread, refetch } = useClientLists(props.mission)
  return lists ? <MissionScopeForm {...props} lists={lists} unread={unread} onClientUpdated={refetch} /> : <LoadingSpinner />
}
