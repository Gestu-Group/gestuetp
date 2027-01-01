import { useState } from 'react'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useAuth } from '../../../hooks/useAuth'
import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'
import { TEXT_LINK } from '../frame/frameStyles'
import type { ControlAssignmentRow, MissionDetail } from '../useMissionDetail'
import type { MissionUserRole } from '../useMissionUserRole'
import { ReviewWorkspace } from './ReviewWorkspace'
import { useReviewData } from './useReviewData'

interface MissionReviewTabProps {
  mission: MissionDetail
  domains: DomainWithControls[]
  assignments: ControlAssignmentRow[]
  excluded: Set<string>
  role: MissionUserRole
  onRefetch: () => void
  /** Vue d'ensemble de la revue interne. */
  onOverview: () => void
}

/** Relecture contrôle par contrôle : le chef de mission valide, l'associé relit l'essentiel. */
export function MissionReviewTab({ mission, domains, assignments, excluded, role, onRefetch, onOverview }: MissionReviewTabProps): JSX.Element {
  const { profile } = useAuth()
  const data = useReviewData({ mission, domains, assignments, excluded, userId: profile?.id })
  // Après l'ouverture, une actualisation garde l'écran et le contrôle ouvert.
  const [opened, setOpened] = useState(false)
  if (!opened && !data.loading && !data.error) setOpened(true)
  const retry = <button type="button" className={SECONDARY_BUTTON} onClick={data.refetch}>Réessayer</button>
  if (!opened && data.error) return <div className="space-y-3"><ErrorAlert message={data.error} />{retry}</div>
  if (!opened) return <LoadingSpinner />
  const back = ['internal_review', 'client_review'].includes(mission.status) && <button type="button" className={TEXT_LINK} onClick={onOverview}>Retour à la revue interne</button>
  if (data.entries.length === 0) return <div className="space-y-3">{back}<EmptyState title="Aucun contrôle à relire" description="Les contrôles soumis par votre équipe apparaîtront ici." /></div>

  return (
    <div className="space-y-4">
      {back}
      {data.error && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-[13px] text-red-700"><p role="alert">La liste n&rsquo;est pas à jour : l&rsquo;actualisation a échoué.</p>{retry}</div>}
      <ReviewWorkspace mission={mission} entries={data.entries} role={role} onChanged={() => { data.refetch(); onRefetch() }} />
    </div>
  )
}
