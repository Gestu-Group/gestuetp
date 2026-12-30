import { getMissionPhases, STATUS_TO_PHASE_INDEX } from '../mission-constants'
import { AUDITOR_FORBIDDEN_TABS, type MissionTab } from '../missionTab'
import type { MissionDetail } from '../useMissionDetail'
import type { ControlCounts } from './missionCounts'

/** `open` : étape possible dès maintenant, sans être l'étape en cours. */
export type StepState = 'done' | 'current' | 'open' | 'upcoming'

export interface MissionStep {
  key: string
  label: string
  state: StepState
  detail: string
  tab: MissionTab
  /** La personne peut ouvrir cette étape. */
  reachable: boolean
}

export interface StepInput {
  mission: Pick<MissionDetail, 'status' | 'workflow_version' | 'kind' | 'workflow_disabled_steps' | 'client_id' | 'cabinet_id'>
  counts: ControlCounts
  /** Contrôles chargés : sans eux, aucun nombre n'est affiché. */
  known: boolean
  /** Toutes les évaluations de la mission sont validées. */
  allApproved: boolean
  isPrivileged: boolean
}

/** La clôture se prépare quand tout est validé, à la dernière étape avant elle. */
export function canPrepareClosure({ mission, allApproved, isPrivileged }: Omit<StepInput, 'counts' | 'known'>): boolean {
  const withClient = getMissionPhases(mission).some((p) => p.key === 'client_review')
  return isPrivileged && allApproved && mission.status === (withClient ? 'client_review' : 'internal_review')
}

function currentDetail(key: string, { counts, known, allApproved }: StepInput): string {
  if (!known || counts.total === 0) return 'En cours'
  if (key === 'fieldwork') return `${counts.evaluated} sur ${counts.total} évalués`
  if (key === 'internal_review') return `${counts.approved} sur ${counts.total} validés`
  if (key === 'client_review') return allApproved ? 'Tout est validé' : `${counts.approved} sur ${counts.total} validés`
  return 'En cours'
}

export function buildMissionSteps(input: StepInput): MissionStep[] {
  const { mission, counts, isPrivileged } = input
  const closed = mission.status === 'closure'
  const at = STATUS_TO_PHASE_INDEX[mission.status]

  return getMissionPhases(mission)
    .filter((p) => p.key !== 'action_plan' || closed)
    .map((p) => {
      let state: StepState = p.index < at || (closed && p.key === 'closure') ? 'done' : p.index === at ? 'current' : 'upcoming'
      if (p.key === 'action_plan' || (p.key === 'closure' && state === 'upcoming' && canPrepareClosure(input))) state = 'open'
      const detail = state === 'done' ? 'Terminé'
        : state === 'upcoming' ? 'À venir'
          : state === 'current' ? currentDetail(p.key, input)
            : p.key === 'action_plan' ? 'Ouvert' : 'Possible'
      // Tant que des contrôles attendent, la revue commence par leur validation.
      const tab: MissionTab = p.key === 'internal_review' && state === 'current' && counts.toValidate > 0 ? 'review' : (p.key as MissionTab)
      return { key: p.key, label: p.label, state, detail, tab, reachable: state !== 'upcoming' && (isPrivileged || !AUDITOR_FORBIDDEN_TABS.has(tab)) }
    })
}

/** Étape à laquelle appartient l'écran affiché. */
export function stepOfTab(tab: MissionTab): string {
  return tab === 'review' ? 'internal_review' : tab
}
