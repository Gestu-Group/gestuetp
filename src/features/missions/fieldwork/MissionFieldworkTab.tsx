import { useCallback, useMemo, useState } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'
import { useAuditorAssessments } from '../useAuditorAssessments'
import type { ControlAssignmentRow, MissionDetail } from '../useMissionDetail'
import { useReviewAssessments } from '../useReviewAssessments'
import { buildWorkItems } from './fieldworkModel'
import { FieldworkStatus } from './FieldworkStatus'
import { FieldworkWorkspace } from './FieldworkWorkspace'
import { InterControlProvider } from './interControl'
import { useAssessmentActions } from './useAssessmentActions'
import { useFieldworkSupport } from './useFieldworkSupport'

interface MissionFieldworkTabProps {
  mission: MissionDetail
  domains: DomainWithControls[]
  assignments: ControlAssignmentRow[]
  excluded: Set<string>
  onRefetch: () => void
  onOpenPlanning: () => void
  /** Contrôle affiché à l'ouverture. */
  initialControlId?: string | null
}

export function MissionFieldworkTab({ mission, domains, assignments, excluded, onRefetch, onOpenPlanning, initialControlId }: MissionFieldworkTabProps): JSX.Element {
  const { profile } = useAuth()
  const own = useAuditorAssessments(mission.id)
  const others = useReviewAssessments(mission.id)
  const support = useFieldworkSupport(mission.id, domains)
  const isLead = profile?.id === mission.lead_auditor_user?.id
  const isAssociate = profile?.id === mission.associate_user?.id
  const seesAll = isLead || isAssociate

  const items = useMemo(() => {
    const mine = new Set(own.assessments.map((a) => a.id))
    // Le chef de mission et l'associé voient aussi ce que les autres ont soumis.
    const assessments = seesAll ? [...own.assessments, ...others.assessments.filter((a) => !mine.has(a.id))] : own.assessments
    const holders = new Map(assignments.map((a) => [a.control_id, { id: a.auditor_id, name: `${a.auditor.first_name} ${a.auditor.last_name}` }]))
    return buildWorkItems({ domains, assessments, holders, risks: support.risks, waiting: support.waiting, excluded, userId: profile?.id, seesAll })
  }, [own.assessments, others.assessments, support.risks, support.waiting, assignments, domains, excluded, profile?.id, seesAll])

  const { refetch: refetchOwn, patchLocal } = own
  const { refetch: refetchOthers } = others
  const { refetch: refetchSupport } = support
  const refetchAll = useCallback(() => { refetchOwn(); refetchOthers(); refetchSupport(); onRefetch() }, [refetchOwn, refetchOthers, refetchSupport, onRefetch])
  const actions = useAssessmentActions(refetchAll, patchLocal)

  // Après l'ouverture, une actualisation ou son échec garde l'écran : le contrôle ouvert et la saisie restent en place.
  const [opened, setOpened] = useState(false)
  const loading = own.loading || (seesAll && others.loading) || support.loading
  const error = own.error ?? (seesAll ? others.error : null)
  if (!opened && !loading && !error) setOpened(true)
  const retry = <button type="button" className={SECONDARY_BUTTON} onClick={refetchAll}>Réessayer</button>
  if (!opened && loading) return <LoadingSpinner />
  if (!opened && error) return <div className="space-y-3"><ErrorAlert message={error} />{retry}</div>
  if (items.length === 0) {
    return <EmptyState title="Aucun contrôle à évaluer" description={seesAll ? 'Cette mission n’a aucun contrôle dans son périmètre.' : 'Le chef de mission ne vous a pas encore confié de contrôle.'} />
  }

  return (
    <InterControlProvider missionId={mission.id}>
      <div className="space-y-4">
        {error && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-[13px] text-red-700"><p role="alert">La liste n’est pas à jour : l’actualisation a échoué.</p>{retry}</div>}
        {support.failed && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">Les contrôles à examiner en premier ne se chargent pas. Rechargez la page.</p>}
        <FieldworkStatus mission={mission} items={items} canLaunch={seesAll} onLaunched={onRefetch} />
        <FieldworkWorkspace mission={mission} items={items} seesAll={seesAll} isLead={isLead} isAssociate={isAssociate} actions={actions} initialControlId={initialControlId} onChanged={refetchAll} onOpenPlanning={onOpenPlanning} />
      </div>
    </InterControlProvider>
  )
}
