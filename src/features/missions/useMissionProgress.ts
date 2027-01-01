import { useMemo } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { conformityOf, countControls, countDomains, scopeDomains, type ControlCounts, type DomainCounts } from './frame/missionCounts'
import { hasClientReviewPhase } from './mission-constants'
import { buildMissionSteps, canPrepareClosure, type MissionStep } from './frame/missionSteps'
import { computeNextAction, type MissionAction, type MyWork, type NextActionInput } from './frame/nextAction'
import { countObservations, type MissionFollowUp } from './client-review/observationState'
import { planState, type PlanData } from './action-plan/planModel'
import { canDecide } from './review/reviewModel'
import type { ControlAssignmentRow, MissionDetail } from './useMissionDetail'
import type { MissionUserRole } from './useMissionUserRole'
import type { AssessmentWithControl } from './useAuditorAssessments'
import type { DomainWithControls } from '../frameworks/useFrameworkDetail'

export interface MissionProgress {
  steps: MissionStep[]
  counts: ControlCounts
  domains: DomainCounts[]
  conformity: { score: number; basis: number } | null
  mine: MyWork
  unassigned: number
  canClose: boolean
  /** Prochaine action ; la première partie manquante du cadrage est fournie par la vue d'ensemble. */
  nextAction: (scoping?: NextActionInput['scoping']) => MissionAction
}

interface ProgressInput {
  mission: MissionDetail | null
  assessments: AssessmentWithControl[]
  assignments: ControlAssignmentRow[]
  domains: DomainWithControls[]
  excluded: Set<string>
  role: MissionUserRole
  /** Évaluations chargées. */
  known: boolean
  followUp: MissionFollowUp | null
  plan: PlanData | null
}

/** Calcul unique de l'avancement : en-tête, étapes et vue d'ensemble lisent les mêmes nombres. */
export function useMissionProgress({ mission, assessments, assignments, domains, excluded, role, known, followUp, plan: planData }: ProgressInput): MissionProgress | null {
  const { profile } = useAuth()
  const userId = profile?.id

  return useMemo(() => {
    if (!mission || role.loading) return null
    // Un auditeur ne compte que ses contrôles : c'est tout ce qu'il peut ouvrir.
    const scoped = scopeDomains(domains, excluded, role.isPrivileged ? undefined : role.assignedControlIds)
    const ids = scoped.flatMap((d) => d.controls.map((c) => c.id))
    const inScope = new Set(ids)
    const rows = assessments.filter((a) => inScope.has(a.control_id))
    const counts = countControls(ids, rows)

    const assigned = new Set(assignments.filter((a) => inScope.has(a.control_id)).map((a) => a.control_id))
    const myIds = role.isPrivileged
      ? assignments.filter((a) => a.auditor_id === userId && inScope.has(a.control_id)).map((a) => a.control_id)
      : ids
    const mySet = new Set(myIds)
    // Une observation retenue rouvre le contrôle en brouillon : il est à corriger, pas à évaluer.
    const returned = rows.filter((a) => a.status === 'rejected' || (mission.status === 'client_review' && a.status === 'draft'))
    const myReturned = returned.filter((a) => mySet.has(a.control_id)).length
    const mine: MyWork = {
      assigned: myIds.length,
      returned: myReturned,
      toEvaluate: countControls(myIds, rows).toEvaluate - myReturned,
      // Personne ne valide sa propre évaluation (même règle côté serveur).
      toDecide: rows.filter((a) => a.auditor_id !== userId && canDecide(a.status, role, mission.status)).length,
    }

    // Même condition que le serveur à la clôture : toutes les évaluations validées.
    const allApproved = known && assessments.length > 0 && assessments.every((a) => a.status === 'approved')
    const agreed = Boolean(followUp?.agreement?.given_at)
    const base = { mission, allApproved, agreed, isPrivileged: role.isPrivileged }
    const canClose = canPrepareClosure(base)
    const observations = followUp && countObservations(followUp.observations)
    const report = followUp?.report ? (followUp.report.delivered_at || (followUp.report.file_path && mission.client_id === mission.cabinet_id) ? 'delivered' : followUp.report.file_path ? 'saved' : 'missing') : 'none'
    const plan = planData && planState(planData)
    const unassigned = ids.filter((id) => !assigned.has(id)).length

    return {
      steps: buildMissionSteps({ ...base, counts, known, observations, unassigned, plan }),
      counts, mine, unassigned, canClose,
      domains: countDomains(scoped, rows),
      conformity: conformityOf(rows),
      nextAction: (scoping) => computeNextAction({
        mission, counts, mine, unassigned, canClose, scoping, plan,
        review: {
          associateName: mission.associate_user ? `${mission.associate_user.first_name} ${mission.associate_user.last_name}` : null,
          withClient: hasClientReviewPhase(mission),
          toAssociate: rows.filter((a) => a.status === 'in_review').length,
          agreement: !followUp ? 'unknown' : agreed ? 'given' : followUp.agreement ? 'requested' : 'none',
          cancelled: Boolean(followUp?.cancelled),
        },
        followUp: followUp && observations && { observations, report, requested: Boolean(followUp.request?.requested_at), returned: Boolean(followUp.request?.returned_at) },
        returned: returned.length,
        role: role.isAssociate ? 'associate' : role.isLead ? 'lead' : 'auditor',
        alsoAssociate: role.isAssociate && role.isLead,
        clientName: mission.client?.name ?? 'l’organisation auditée',
      }),
    }
  }, [mission, assessments, assignments, domains, excluded, role.loading, role.isPrivileged, role.isAssociate, role.isLead, role.assignedControlIds, known, followUp, planData, userId])
}
