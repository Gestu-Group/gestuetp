import { getMissionPhases } from '../../missions/mission-constants'
import type { TaskMission } from './clientTasks'

export interface MissionSteps { labels: string[]; current: number }

/** Étapes réelles de la mission : leur nombre dépend du parcours. La préparation compte avec la première étape. */
export function missionSteps(mission: Pick<TaskMission, 'status' | 'kind' | 'workflow_version' | 'workflow_disabled_steps' | 'client_id' | 'cabinet_id'>): MissionSteps {
  const phases = getMissionPhases(mission)
  return { labels: phases.map((p) => p.label), current: Math.max(0, phases.findIndex((p) => p.key === mission.status)) }
}
