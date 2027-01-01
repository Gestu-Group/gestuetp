import type { Mission } from '../../types/database.types'

/** L'organisation s'audite elle-même (client = cabinet) : personne à prévenir sur un portail. */
export function missionHasClientPortal(mission: Pick<Mission, 'client_id' | 'cabinet_id'>): boolean {
  return mission.client_id !== mission.cabinet_id
}
