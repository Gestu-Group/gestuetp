import { useMemo, useState } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useAuth } from '../../../hooks/useAuth'
import { useToast } from '../../../hooks/useToast'
import { plural } from '../../../lib/plural'
import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'
import type { MissionFollowUpApi } from '../client-review/useMissionFollowUp'
import { closureResults } from '../closure/closureResults'
import { ResultsCard } from '../closure/ResultsCard'
import { useDraftReport } from '../closure/useDraftReport'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { conformityOf } from '../frame/missionCounts'
import { hasClientReviewPhase, isStepEnabled } from '../mission-constants'
import type { MissionTab } from '../missionTab'
import { ObservationsConsultationPanel } from '../observations/ObservationsConsultationPanel'
import { AssociateDialog } from '../overview/AssociateDialog'
import { NextActionCard } from '../overview/NextActionCard'
import { associateGroups, leadOnly, pointsToCheck } from '../review/reviewModel'
import { useReviewActions } from '../review/useReviewActions'
import { useReviewData } from '../review/useReviewData'
import type { AssessmentWithControl } from '../useAuditorAssessments'
import type { ControlAssignmentRow, MissionDetail } from '../useMissionDetail'
import type { MissionProgress } from '../useMissionProgress'
import type { MissionUserRole } from '../useMissionUserRole'
import { AgreementCard } from './AgreementCard'
import { GiveAgreementDialog, RequestAgreementDialog } from './AgreementDialogs'
import { MessagesCard } from './MessagesCard'
import { PointReview } from './PointReview'
import { PointsCard } from './PointsCard'
import { RemainingCard } from './RemainingCard'
import { ReturnControlsDialog } from './ReturnControlsDialog'
import { SendToClientDialog } from './SendToClientDialog'
import { useCheckedPoints } from './useCheckedPoints'

interface MissionInternalReviewTabProps {
  mission: MissionDetail
  domains: DomainWithControls[]
  assignments: ControlAssignmentRow[]
  assessments: AssessmentWithControl[]
  excluded: Set<string>
  progress: MissionProgress
  role: MissionUserRole
  /** Échec du chargement des évaluations de la mission. */
  failed: boolean
  followUp: MissionFollowUpApi
  onRefetch: () => void
  onGo: (tab: MissionTab, sub?: string) => void
}

type Dialog = 'request' | 'agreement' | 'send' | 'associate' | 'return'
const DIALOGS: readonly Dialog[] = ['request', 'agreement', 'send', 'associate']

/** Vue d'ensemble de la revue : ce qui reste, ce qui mérite un second regard, l'accord de l'associé, puis la transmission. */
export function MissionInternalReviewTab(props: MissionInternalReviewTabProps): JSX.Element {
  const { mission, domains, assignments, assessments, excluded, progress, role, failed: assessmentsFailed, followUp, onRefetch, onGo } = props
  const { profile } = useAuth()
  const toast = useToast()
  const data = useReviewData({ mission, domains, assignments, excluded, userId: profile?.id })
  const actions = useReviewActions(mission.id)
  const report = useDraftReport()
  const { checked, check } = useCheckedPoints(mission.id, profile?.id ?? '')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [point, setPoint] = useState<string | null>(null)
  const [opened, setOpened] = useState(false)
  const points = useMemo(() => pointsToCheck(data.entries, data.gaps), [data.entries, data.gaps])
  const results = useMemo(() => closureResults(domains, assessments, excluded), [domains, assessments, excluded])

  const unread = assessmentsFailed || followUp.failed
  const failed = data.error ?? (unread ? 'L’état de la revue n’a pas pu être chargé.' : null)
  const refetch = (): void => { data.refetch(); onRefetch() }
  if (!opened && !data.loading && !data.error) setOpened(true)
  if (failed && (!opened || unread)) return <div className="space-y-3"><ErrorAlert message={failed} /><button type="button" className={SECONDARY_BUTTON} onClick={refetch}>Réessayer</button></div>
  if (!opened) return <LoadingSpinner />

  const reviewing = mission.status === 'internal_review'
  const agreed = Boolean(followUp.data?.agreement?.given_at)
  const show = (d: Dialog): void => { actions.clearError(); setDialog(d) }
  if (point !== null) {
    return <PointReview mission={mission} points={points} startKey={point} actions={actions} canReturn={reviewing} agreed={agreed} onChecked={check} onReturned={refetch} onBack={() => setPoint(null)} />
  }

  const nameOf = (u: MissionDetail['lead_auditor_user'], other: string): string => (u ? `${u.first_name} ${u.last_name}` : other)
  const associateName = nameOf(mission.associate_user, 'L’associé')
  const leadName = nameOf(mission.lead_auditor_user, 'Le chef de mission')
  const context = { mission, reviewer: role, leadName }
  const returnable = data.entries.filter((e) => e.assessment.status !== 'rejected')
  const unsettled = data.entries.filter((e) => e.assessment.status === 'submitted').length
  const openPoints = points.filter((p) => !checked.has(p.key)).length
  const withClient = hasClientReviewPhase(mission)
  const provisional = progress.counts.approved < progress.counts.total
  const done = (message: string): void => { setDialog(null); toast.success(message); refetch() }
  const next = progress.nextAction(null)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-5">
        {data.error && <ErrorAlert message="Cet écran n’est pas à jour : l’actualisation a échoué." />}
        {reviewing && (
          <NextActionCard action={next.target?.tab === 'internal_review' && !next.target.sub ? { ...next, target: undefined } : next}
            onGo={(t) => { const wanted = t.tab === 'internal_review' ? DIALOGS.find((d) => d === t.sub) : undefined; if (wanted) show(wanted); else onGo(t.tab, t.sub) }}
            secondary={returnable.length > 0 ? { label: 'Renvoyer des contrôles', onClick: () => show('return') } : undefined} />
        )}
        {reviewing && (
          <RemainingCard toDecide={progress.mine.toDecide} isAssociate={role.isAssociate} waiting={role.isLead ? 0 : unsettled} leadName={leadName}
            correcting={data.entries.filter((e) => e.assessment.status === 'rejected').map((e) => e.item)} unsubmitted={data.unsubmitted} onOpenReview={() => onGo('review')} />
        )}
        {isStepEnabled(mission, 'review.quality') && <PointsCard points={points} checked={checked} onOpen={setPoint} />}
        {mission.workflow_version === 'controle' && (
          <section className={CARD}>
            <ObservationsConsultationPanel missionId={mission.id} heading="Consultation de l'assujetti"
              subheading="Remarques non bloquantes de l'assujetti sur les contrôles. Répondez et décidez d'ajuster ou de conserver le constat, puis clôturez. L'assujetti commente via son portail (accès contributeur)."
              emptyLabel="L'assujetti n'a pas encore déposé de remarque. Invitez un contact assujetti en « contributeur » pour ouvrir la consultation." />
          </section>
        )}
        {isStepEnabled(mission, 'review.discussion') && <MessagesCard missionId={mission.id} otherName={role.isLead && role.isAssociate ? null : role.isAssociate ? leadName : mission.associate_user ? associateName : null} />}
      </div>
      <div className="min-w-0 space-y-5">
        {followUp.data && (
          <AgreementCard followUp={followUp.data} associateId={mission.associate_id} associateName={associateName} leadName={leadName} isAssociate={role.isAssociate} withClient={withClient}
            groups={associateGroups(data.entries, context).filter((g) => g.entries.length > 0)} leadOnly={leadOnly(data.entries, context).length} onOpenControls={() => onGo('review')} />
        )}
        <ResultsCard title={provisional ? 'Résultats provisoires' : 'Résultats'} {...results} />
        <section className={CARD}>
          <h2 className={CARD_TITLE}>Rapport</h2>
          <p className="mt-1 text-[13px] text-gray-700">Le projet de rapport, avec les résultats d&rsquo;aujourd&rsquo;hui.</p>
          <button type="button" className={`${SECONDARY_BUTTON} mt-3 min-h-11`} disabled={report.previewing} onClick={() => void report.preview(mission)}>{report.previewing ? 'Préparation...' : 'Voir l’aperçu'}</button>
        </section>
      </div>
      {report.modal}
      {dialog === 'request' && <RequestAgreementDialog associateName={associateName} toAssociate={data.entries.filter((e) => e.assessment.status === 'in_review').length} points={openPoints} actions={actions} onClose={() => setDialog(null)} onDone={() => done('Accord demandé')} />}
      {dialog === 'agreement' && <GiveAgreementDialog controls={assessments.length} score={conformityOf(assessments)?.score ?? null} actions={actions} onClose={() => setDialog(null)} onDone={() => done('Accord enregistré')} />}
      {dialog === 'return' && <ReturnControlsDialog entries={returnable} agreed={agreed} actions={actions} onClose={() => setDialog(null)} onDone={(n) => done(plural(n, 'contrôle renvoyé', 'contrôles renvoyés'))} />}
      {dialog === 'send' && <SendToClientDialog mission={mission} count={progress.counts.total} onClose={() => setDialog(null)} onSent={refetch} />}
      {dialog === 'associate' && <AssociateDialog mission={mission} label="Associé" onClose={() => setDialog(null)} onSaved={refetch} />}
    </div>
  )
}
