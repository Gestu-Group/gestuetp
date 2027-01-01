import { useState, useCallback } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useMissionDetail } from '../features/missions/useMissionDetail'
import { useAllAssessments } from '../features/missions/useAllAssessments'
import { useMissionProgress } from '../features/missions/useMissionProgress'
import { useMissionUserRole } from '../features/missions/useMissionUserRole'
import { parsePlanningTab, parseScopingTab, type MissionTab, type ScopingTab } from '../features/missions/missionTab'
import { useMissionFollowUp } from '../features/missions/client-review/useMissionFollowUp'
import { useActionPlan } from '../features/missions/action-plan/useActionPlan'
import { useMissionTab } from '../features/missions/useMissionTab'
import { useMissionExclusions } from '../features/missions/planning/useMissionExclusions'
import { MissionDateDialog } from '../features/missions/frame/MissionDateDialog'
import { MissionHeader } from '../features/missions/frame/MissionHeader'
import { useFrameHeight } from '../features/missions/frame/useFrameHeight'
import { ReviewSummaryStrip } from '../features/missions/review/ReviewSummaryStrip'
import { MissionStepBar } from '../features/missions/frame/MissionStepBar'
import { MissionOverviewTab } from '../features/missions/overview/MissionOverviewTab'
import { MissionScopingTab } from '../features/missions/scoping/MissionScopingTab'
import { MissionPlanningTab } from '../features/missions/planning/MissionPlanningTab'
import { MissionFieldworkTab } from '../features/missions/fieldwork/MissionFieldworkTab'
import { MissionAuditedRisksTab } from '../features/missions/MissionAuditedRisksTab'
import { MissionReviewTab } from '../features/missions/review/MissionReviewTab'
import { MissionInternalReviewTab } from '../features/missions/internal-review/MissionInternalReviewTab'
import { MissionClientReviewTab } from '../features/missions/client-review/MissionClientReviewTab'
import { MissionClosureTab } from '../features/missions/closure/MissionClosureTab'
import { MissionActionPlanTab } from '../features/missions/action-plan/MissionActionPlanTab'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { ErrorAlert } from '../components/ui/ErrorAlert'

export function MissionDetailPage(): JSX.Element {
  const { id } = useParams<{ id: string }>()
  const { mission, members, assignments, domains, loading, error, refetch: refetchMission } = useMissionDetail(id)
  const userRole = useMissionUserRole(mission)
  const { activeTab, setActiveTab, assessmentId, observedId, openAssessment, visitKey, choosing } = useMissionTab(userRole, Boolean(mission))
  // Relu à chaque changement d'écran : les nombres suivent le travail fait dans les autres onglets.
  const { assessments: allAssessments, loading: allLoading, failed, refetch: refetchAllAssessments } = useAllAssessments(id, activeTab)
  const followUp = useMissionFollowUp(mission, userRole.isPrivileged, activeTab)
  const { refetch: refetchFollowUp } = followUp
  const plan = useActionPlan(mission?.id, mission?.status === 'closure', activeTab)
  const refetch = useCallback(() => { refetchMission(); refetchAllAssessments(); refetchFollowUp() }, [refetchMission, refetchAllAssessments, refetchFollowUp])
  const controlToOpen = allAssessments.find((a) => a.id === assessmentId)?.control_id
  const targetLoading = choosing || (Boolean(assessmentId) && allLoading && allAssessments.length === 0)
  const [params] = useSearchParams()
  const [scopingSubTab, setScopingSubTab] = useState<ScopingTab | undefined>(undefined)
  const [editingDate, setEditingDate] = useState(false)
  const frame = useFrameHeight()
  // Les exclusions se modifient dans le cadrage : on les relit en changeant d'écran.
  const excluded = useMissionExclusions(id, activeTab)
  const progress = useMissionProgress({
    mission, assignments, domains, excluded, assessments: allAssessments, role: userRole, followUp: followUp.data, plan: plan.data,
    known: !failed && !(allLoading && allAssessments.length === 0),
  })

  const goTo = useCallback((tab: MissionTab, sub?: string) => {
    setActiveTab(tab)
    setScopingSubTab(tab === 'scoping' ? parseScopingTab(sub ?? null) : undefined)
  }, [setActiveTab])

  if (loading || targetLoading) return error ? <ErrorAlert message={error} /> : <LoadingSpinner />
  if (error) return <ErrorAlert message={error} />
  if (!mission) return <ErrorAlert message="Mission introuvable." />
  // Rôle pas encore connu : ne rien montrer, plutôt qu'une vue qui change ensuite.
  if (!progress) return <LoadingSpinner />
  const editDate = userRole.isPrivileged && mission.status !== 'closure' ? () => setEditingDate(true) : undefined

  return (
    <div className="-m-4 lg:-m-6">
      <div ref={frame} className="z-20 border-b border-gray-200 bg-white px-4 lg:sticky lg:-top-6 lg:px-6">
        <MissionHeader mission={mission} onEditDate={editDate} />
        <MissionStepBar steps={progress.steps} activeTab={activeTab} onOpen={goTo} />
      </div>
      <ReviewSummaryStrip missionId={mission.id} refreshToken={mission} />

      {/* Un changement de phase repart d'un onglet neuf ; une simple actualisation garde filtres et sélection. */}
      <div key={mission.status} className="p-4 lg:p-6">
        {activeTab === 'overview' && (
          <MissionOverviewTab mission={mission} members={members} assignments={assignments} assessments={allAssessments} excluded={excluded}
            progress={progress} role={userRole} failed={failed} onRefetch={refetch} onGo={goTo} onEditDate={editDate} />
        )}
        {activeTab === 'audited_risks' && mission.cabinet_id !== mission.client_id && (
          <MissionAuditedRisksTab missionId={mission.id} />
        )}
        {activeTab === 'scoping' && userRole.isPrivileged && (
          <MissionScopingTab key={params.get('sub') ?? 'cadrage'} mission={mission} members={members} domains={domains} onRefetch={refetch} initialSubTab={parseScopingTab(params.get('sub')) ?? scopingSubTab} onFinished={() => { refetch(); goTo('planning') }} onEditDate={editDate} />
        )}
        {activeTab === 'planning' && userRole.isPrivileged && (
          <MissionPlanningTab key={params.get('sub') ?? 'programme'} initialTab={parsePlanningTab(params.get('sub'))} mission={mission} domains={domains} excluded={excluded} members={members} assignments={assignments} submitted={new Set(allAssessments.filter((a) => a.status !== 'draft' && a.status !== 'rejected').map((a) => a.control_id))}
            onRefetch={refetch} onStarted={() => { refetch(); goTo('fieldwork') }} onGo={goTo} />
        )}
        {activeTab === 'fieldwork' && (
          <MissionFieldworkTab key={visitKey} mission={mission} domains={domains} assignments={assignments} excluded={excluded} onRefetch={refetch} onOpenPlanning={() => goTo('planning')} initialControlId={controlToOpen} />
        )}
        {activeTab === 'review' && userRole.isPrivileged && (
          <MissionReviewTab mission={mission} domains={domains} assignments={assignments} excluded={excluded} role={userRole} onRefetch={refetch} onOverview={() => goTo('internal_review')} />
        )}
        {activeTab === 'internal_review' && userRole.isPrivileged && (
          <MissionInternalReviewTab mission={mission} domains={domains} assignments={assignments} assessments={allAssessments} excluded={excluded}
            progress={progress} role={userRole} failed={failed} followUp={followUp} onRefetch={refetch} onGo={goTo} />
        )}
        {activeTab === 'client_review' && userRole.isPrivileged && (
          <MissionClientReviewTab key={observedId ?? 'observations'} mission={mission} followUp={followUp} next={progress.nextAction(null)} initialAssessmentId={observedId ?? undefined}
            onGo={(t) => goTo(t.tab, t.sub)} onRefetch={refetch} onOpenControl={openAssessment} />
        )}
        {activeTab === 'closure' && (
          <MissionClosureTab mission={mission} domains={domains} assessments={allAssessments} excluded={excluded} progress={progress} role={userRole}
            followUp={followUp} onRefetch={refetch} onGo={goTo} />
        )}
        {activeTab === 'action_plan' && (
          <MissionActionPlanTab mission={mission} role={userRole} api={plan} next={progress.nextAction(null)} onGo={(t) => goTo(t.tab, t.sub)} />
        )}
      </div>
      {editingDate && <MissionDateDialog mission={mission} onClose={() => setEditingDate(false)} onSaved={refetchMission} />}
    </div>
  )
}
