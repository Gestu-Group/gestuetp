import { useState, useEffect, useCallback, useMemo } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useMissionDetail } from '../features/missions/useMissionDetail'
import { useAuditorAssessments } from '../features/missions/useAuditorAssessments'
import { useAllAssessments } from '../features/missions/useAllAssessments'
import { useMissionProgress } from '../features/missions/useMissionProgress'
import { useMissionUserRole } from '../features/missions/useMissionUserRole'
import { AUDITOR_FORBIDDEN_TABS, parseScopingTab, type MissionTab, type ScopingTab } from '../features/missions/missionTab'
import { useMissionTab } from '../features/missions/useMissionTab'
import { MissionDetailHeader } from '../features/missions/MissionDetailHeader'
import { ReviewSummaryStrip } from '../features/missions/review/ReviewSummaryStrip'
import { MissionStepper } from '../features/missions/MissionStepper'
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
import { fetchEngagementContext, EMPTY_ENGAGEMENT_CONTEXT } from '../features/clients/engagementContext'
import { fetchClientIdentity } from '../features/clients/clientNodeIdentity'
import type { CabinetClient } from '../types/database.types'

export function MissionDetailPage(){
  const { id } = useParams<{ id: string }>()
  const { mission, members, assignments, domains, loading, error, refetch: refetchMission } = useMissionDetail(id)
  const userRole = useMissionUserRole(mission)
  const { assessments, refetch: refetchAssessments } = useAuditorAssessments(id)
  const { assessments: allAssessments, loading: allLoading, refetch: refetchAllAssessments } = useAllAssessments(id)
  const refetch = useCallback(() => { refetchMission(); refetchAssessments(); refetchAllAssessments() }, [refetchMission, refetchAssessments, refetchAllAssessments])
  // Pour les auditeurs, on restreint le calcul de progression aux contrôles
  // qui leur sont affectés. Sinon le stepper afficherait par exemple
  // "5/93" (mission complète) alors que l'auditeur n'a accès qu'à 61
  // contrôles, ce qui est trompeur.
  const progressScope = !userRole.isPrivileged && !userRole.loading ? userRole.assignedControlIds : undefined
  const progress = useMissionProgress(mission, allAssessments, domains, progressScope)
  const { activeTab, setActiveTab, assessmentId, openAssessment, visitKey, choosing } = useMissionTab(userRole, Boolean(mission))
  const controlToOpen = allAssessments.find((a) => a.id === assessmentId)?.control_id
  const targetLoading = choosing || (Boolean(assessmentId) && allLoading && allAssessments.length === 0)
  const [params] = useSearchParams()
  const [scopingSubTab, setScopingSubTab] = useState<ScopingTab | undefined>(undefined)
  const [cabinetClient, setCabinetClient] = useState<CabinetClient | null>(null)

  // Filtre les phases du Stepper pour les auditeurs.
  const visiblePhases = useMemo(() => {
    if (userRole.isPrivileged) return progress.phases
    return progress.phases.filter((p) => !AUDITOR_FORBIDDEN_TABS.has(p.key as MissionTab))
  }, [progress.phases, userRole.isPrivileged])

  // Fetch CabinetClient linked to this mission's client_id
  useEffect(() => {
    if (!mission?.client_id || !mission?.cabinet_id) return
    const ac = new AbortController()

    void (async () => {
      const { data } = await supabase
        .from('cabinet_clients')
        .select('*')
        .eq('cabinet_id', mission.cabinet_id)
        .eq('client_org_id', mission.client_id)
        .limit(1)
        .abortSignal(ac.signal)
      if (ac.signal.aborted || !data || data.length === 0) return
      // Identité (P1c.2, nœud) + contexte (P1b, engagement_profiles).
      const [ident, ctx] = await Promise.all([
        fetchClientIdentity(mission.client_id, ac.signal),
        fetchEngagementContext(mission.cabinet_id, mission.client_id, ac.signal),
      ])
      if (ac.signal.aborted) return
      setCabinetClient({ ...EMPTY_ENGAGEMENT_CONTEXT, ...data[0], ...(ident ?? {}), ...(ctx ?? {}) } as unknown as CabinetClient)
    })()

    return () => ac.abort()
  }, [mission?.client_id, mission?.cabinet_id])

  const handleCtaClick = useCallback(() => {
    if (progress.nextAction) {
      setActiveTab(progress.nextAction.tab as MissionTab)
    }
  }, [progress.nextAction, setActiveTab])

  if (loading || targetLoading) return error ? <ErrorAlert message={error} /> : <LoadingSpinner />
  if (error) return <ErrorAlert message={error} />
  if (!mission) return <ErrorAlert message="Mission introuvable." />

  return (
    <div className="-m-7">
      <MissionDetailHeader mission={mission} progress={progress} onCtaClick={handleCtaClick} />
      <ReviewSummaryStrip missionId={mission.id} refreshToken={mission} />
      <MissionStepper phases={visiblePhases} activeTab={activeTab} onTabChange={(t) => { setActiveTab(t as MissionTab); setScopingSubTab(undefined) }} showAuditedRisks={mission.cabinet_id !== mission.client_id} />

      {/* Un changement de phase repart d'un onglet neuf ; une simple actualisation garde filtres et sélection. */}
      <div key={mission.status} className="p-7">
        {activeTab === 'overview' && (
          <MissionOverviewTab mission={mission} members={members} assessments={assessments} domains={domains} progress={progress} onRefetch={refetch} onGoToTab={(t, sub) => { setActiveTab(t as MissionTab); if (t === 'scoping') setScopingSubTab(sub as ScopingTab | undefined) }} />
        )}
        {activeTab === 'audited_risks' && mission.cabinet_id !== mission.client_id && (
          <MissionAuditedRisksTab missionId={mission.id} />
        )}
        {activeTab === 'scoping' && userRole.isPrivileged && (
          <MissionScopingTab key={params.get('sub') ?? 'cadrage'} mission={mission} members={members} domains={domains} client={cabinetClient} onRefetch={refetch} initialSubTab={scopingSubTab ?? parseScopingTab(params.get('sub'))} />
        )}
        {activeTab === 'planning' && userRole.isPrivileged && (
          <MissionPlanningTab key={params.get('sub') === 'entretiens' ? 'entretiens' : 'programme'} openInterviews={params.get('sub') === 'entretiens'} mission={mission} domains={domains} members={members} assignments={assignments} onRefetch={refetch} onGoToPhase={(t) => setActiveTab(t as MissionTab)} />
        )}
        {activeTab === 'fieldwork' && (
          <MissionFieldworkTab key={visitKey} mission={mission} domains={domains} members={members} assignments={assignments} onRefetch={refetch} initialControlId={controlToOpen} />
        )}
        {activeTab === 'review' && userRole.isPrivileged && (
          <MissionReviewTab mission={mission} />
        )}
        {activeTab === 'internal_review' && userRole.isPrivileged && (
          <MissionInternalReviewTab mission={mission} onStatusChange={refetch} />
        )}
        {activeTab === 'client_review' && userRole.isPrivileged && (
          <MissionClientReviewTab mission={mission} onOpenControl={openAssessment} />
        )}
        {activeTab === 'closure' && (
          <MissionClosureTab mission={mission} onRefetch={refetch} />
        )}
        {activeTab === 'action_plan' && (
          <MissionActionPlanTab mission={mission} />
        )}
      </div>
    </div>
  )
}
