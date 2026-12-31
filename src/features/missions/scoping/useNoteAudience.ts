import { useEdition } from '../../edition/EditionContext'
import { missionHasClientPortal } from '../missionPortal'
import type { MissionDetail } from '../useMissionDetail'
import type { NoteAudience } from './note/noteState'

/** À qui la note est destinée. Un régulateur fixe le contrôle : l'organisation est informée (même règle en base, scoping_note_informative). */
export function useNoteAudience(mission: Pick<MissionDetail, 'client_id' | 'cabinet_id' | 'workflow_version'>): NoteAudience {
  const { hasCapability } = useEdition()
  if (!missionHasClientPortal(mission, hasCapability)) return 'internal'
  return mission.workflow_version === 'controle' || hasCapability('supervision') ? 'information' : 'client'
}
