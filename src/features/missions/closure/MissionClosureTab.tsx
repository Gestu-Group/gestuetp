import { Suspense, useMemo, useState } from 'react'
import { lazyPart } from '../../../lib/lazyLoad'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'
import type { AuditReportData } from '../../reports/generateAuditReportPDF'
import { loadAuditReportData } from '../../reports/loadAuditReportData'
import type { MissionFollowUpApi } from '../client-review/useMissionFollowUp'
import { countObservations } from '../client-review/observationState'
import { ChecklistCard } from '../overview/ChecklistCard'
import type { MissionTab } from '../missionTab'
import type { AssessmentWithControl } from '../useAuditorAssessments'
import type { MissionDetail } from '../useMissionDetail'
import type { MissionProgress } from '../useMissionProgress'
import type { MissionUserRole } from '../useMissionUserRole'
import { closureRows } from './closureRows'
import { ClosureActionsCard } from './ClosureActionsCard'
import { ConclusionCard } from './ConclusionCard'
import { FinalReportCard } from './FinalReportCard'
import { ResultsCard } from './ResultsCard'
import { RiskPromotionCard } from './RiskPromotionCard'
import { suggestConclusion } from './auditConclusion'
import { closureResults } from './closureResults'
import { useClosureActions } from './useClosureActions'
import { useConclusion } from './useConclusion'

// Aperçu react-pdf chargé à la demande : hors du chargement initial.
const AuditReportV2Modal = lazyPart(() => import('../../reports/audit-report-v2/AuditReportV2Modal'))

interface MissionClosureTabProps {
  mission: MissionDetail
  domains: DomainWithControls[]
  assessments: AssessmentWithControl[]
  excluded: Set<string>
  progress: MissionProgress
  role: MissionUserRole
  followUp: MissionFollowUpApi
  onRefetch: () => void
  onGo: (tab: MissionTab) => void
}

/** Fin de mission : le chef prépare la conclusion, l'associé clôture, puis le rapport est conservé et remis. */
export function MissionClosureTab({ mission, domains, assessments, excluded, progress, role, followUp, onRefetch, onGo }: MissionClosureTabProps): JSX.Element {
  const toast = useToast()
  const conclusion = useConclusion(mission, followUp.data?.request ?? null)
  const actions = useClosureActions(mission.id)
  const [draft, setDraft] = useState<AuditReportData | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const results = useMemo(() => closureResults(domains, assessments, excluded, role.isPrivileged ? undefined : role.assignedControlIds), [domains, assessments, excluded, role])
  const closed = mission.status === 'closure'

  if (role.loading) return <LoadingSpinner />
  if (role.isAuditor && role.assignedControlIds.size === 0) {
    return <EmptyState title="Aucun contrôle affecté" description="Vous n'avez pas de contrôle dans cette mission, donc aucun résultat à consulter ici." />
  }
  if (role.isPrivileged && followUp.failed) return <div className="space-y-3"><ErrorAlert message="L’état de la clôture n’a pas pu être chargé." /><button type="button" className={SECONDARY_BUTTON} onClick={followUp.refetch}>Réessayer</button></div>

  const observations = countObservations(followUp.data?.observations ?? [])
  const preview = async (): Promise<void> => {
    setPreviewing(true)
    try {
      setDraft(await loadAuditReportData({ ...mission, audit_conclusion: conclusion.conclusion, audit_conclusion_comment: conclusion.comment }))
    } catch (err) {
      toast.error('Le rapport n’a pas pu être préparé. Réessayez dans un instant.', err)
    } finally {
      setPreviewing(false)
    }
  }
  const canWrite = role.isPrivileged && !(closed && mission.audit_conclusion)
  const suggestion = suggestConclusion(results.score, results.levels)

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-5">
        {!role.isPrivileged && !closed && <p className="rounded-xl border border-gray-200 bg-white p-5 text-sm text-gray-800">Le chef de mission et l’associé préparent la clôture. Vous n’avez rien à faire.</p>}
        {(closed || (role.isPrivileged && followUp.data)) && <ConclusionCard api={conclusion} suggestion={suggestion} closed={closed} readOnly={!canWrite} disabled={conclusion.saving || actions.busy !== null} />}
        {role.isPrivileged && !followUp.data && <LoadingSpinner />}
        {role.isPrivileged && followUp.data && (!closed || !mission.audit_conclusion) && (
          <ClosureActionsCard mission={mission} role={role} conclusion={conclusion} actions={actions} request={followUp.data.request}
            ready={progress.counts.total > 0 && progress.counts.approved === progress.counts.total} sent={mission.status === 'client_review' || !closureRows.needsSending(mission)}
            unexamined={(followUp.data.observations).filter((o) => o.decision === null).map((o) => o.id)} previewing={previewing} onPreview={() => void preview()} onRefetch={onRefetch} />
        )}
        {role.isPrivileged && followUp.data && closed && mission.audit_conclusion && (
          <FinalReportCard mission={mission} report={followUp.data.report} isAssociate={role.isAssociate} actions={actions} previewing={previewing} onPreview={() => void preview()} onRefetch={onRefetch} />
        )}
      </div>
      <div className="space-y-5">
        {role.isPrivileged && !closed && (
          <ChecklistCard title="Avant de clôturer" rows={closureRows.build({ mission, counts: progress.counts, observations, hasConclusion: Boolean(conclusion.conclusion) && !conclusion.dirty, onGo })} />
        )}
        <ResultsCard title={!role.isPrivileged ? 'Vos contrôles' : closed ? 'Résultats figés' : 'Ce qui sera figé'} {...results} />
        {role.isPrivileged && closed && mission.cabinet_id !== mission.client_id && <RiskPromotionCard missionId={mission.id} />}
      </div>
      {draft && <Suspense fallback={null}><AuditReportV2Modal data={draft} onClose={() => setDraft(null)} /></Suspense>}
    </div>
  )
}
