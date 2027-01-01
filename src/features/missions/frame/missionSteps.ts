import { plural } from '../../../lib/plural'
import { getMissionPhases, STATUS_TO_PHASE_INDEX } from '../mission-constants'
import { AUDITOR_FORBIDDEN_TABS, type MissionTab } from '../missionTab'
import type { MissionDetail } from '../useMissionDetail'
import type { ControlCounts } from './missionCounts'
import type { ObservationCounts } from '../client-review/observationState'
import type { PlanState } from '../action-plan/planModel'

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
  /** L'associé a donné son accord sur l'ensemble des résultats. */
  agreed: boolean
  isPrivileged: boolean
  /** Contrôles du périmètre sans auditeur. */
  unassigned?: number
  /** Observations du client ; null si elles ne sont pas chargées. */
  observations?: ObservationCounts | null
  /** État du plan d'action ; null s'il n'est pas chargé. */
  plan?: PlanState | null
}

/** La clôture se prépare quand tout est validé, à la dernière étape avant elle. Sans étape client, l'accord de l'associé est requis. */
export function canPrepareClosure({ mission, allApproved, agreed, isPrivileged }: Omit<StepInput, 'counts' | 'known' | 'observations' | 'unassigned' | 'plan'>): boolean {
  const withClient = getMissionPhases(mission).some((p) => p.key === 'client_review')
  return isPrivileged && allApproved && mission.status === (withClient ? 'client_review' : 'internal_review') && (withClient || agreed)
}

function observationsDetail(o: ObservationCounts | null | undefined): string {
  if (!o) return 'En cours'
  if (o.toExamine > 0) return `${o.toExamine} à examiner`
  if (o.correcting > 0) return plural(o.correcting, 'correction', 'corrections')
  return o.total === 0 ? 'Aucune reçue' : plural(o.total, 'examinée', 'examinées')
}

function planDetail(plan: PlanState | null | undefined, isPrivileged: boolean): string {
  if (!plan) return 'Ouvert'
  if (plan.empty) return 'Aucun écart'
  if (plan.phase === 'draft') return !isPrivileged ? 'En préparation' : plan.followUp ? 'À envoyer' : 'À remettre'
  if (plan.phase === 'delivered') return 'Remis'
  return `${plural(plan.counts.done, 'terminée', 'terminées')} sur ${plan.counts.total}`
}

function currentDetail(key: string, { counts, known, observations, isPrivileged, unassigned, allApproved, agreed }: StepInput): string {
  if (key === 'client_review') return observationsDetail(observations)
  // Un auditeur ne lit que ses propres affectations : le nombre serait faux pour lui.
  if (key === 'planning' && isPrivileged && counts.total > 0 && unassigned !== undefined) return `${counts.total - unassigned} sur ${counts.total} affectés`
  if (!known || counts.total === 0) return 'En cours'
  if (key === 'fieldwork') return `${counts.evaluated} sur ${counts.total} évalués`
  if (key === 'internal_review' && isPrivileged && allApproved) return agreed ? 'Accord donné' : 'Accord attendu'
  if (key === 'internal_review') return `${counts.approved} sur ${counts.total} validés`
  return 'En cours'
}

export function buildMissionSteps(input: StepInput): MissionStep[] {
  const { mission, isPrivileged } = input
  const closed = mission.status === 'closure'
  const at = STATUS_TO_PHASE_INDEX[mission.status]

  return getMissionPhases(mission)
    .filter((p) => p.key !== 'action_plan' || closed)
    .map((p) => {
      let state: StepState = p.index < at || (closed && p.key === 'closure') ? 'done' : p.index === at ? 'current' : 'upcoming'
      const plan = input.plan
      const finished = plan?.empty || plan?.phase === 'delivered' || (plan?.phase === 'followed' && plan.counts.total > 0 && plan.counts.done === plan.counts.total)
      if (p.key === 'action_plan' && finished) state = 'done'
      else if (p.key === 'action_plan' || (p.key === 'closure' && state === 'upcoming' && canPrepareClosure(input))) state = 'open'
      const detail = state === 'done' ? (p.key === 'action_plan' ? planDetail(plan, isPrivileged) : 'Terminé')
        : state === 'upcoming' ? 'À venir'
          : state === 'current' ? currentDetail(p.key, input)
            : p.key === 'action_plan' ? planDetail(input.plan, isPrivileged) : 'Possible'
      // Cast : les clés des étapes sont des onglets.
      const tab = p.key as MissionTab
      return { key: p.key, label: p.label, state, detail, tab, reachable: state !== 'upcoming' && (isPrivileged || !AUDITOR_FORBIDDEN_TABS.has(tab)) }
    })
}

/** Étape à laquelle appartient l'écran affiché. */
export function stepOfTab(tab: MissionTab): string {
  return tab === 'review' ? 'internal_review' : tab
}
