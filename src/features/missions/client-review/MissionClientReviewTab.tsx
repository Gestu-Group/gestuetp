import { useState } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'
import { isPast } from '../evidenceStatus'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { longDate } from '../frame/missionDates'
import type { ActionTarget, MissionAction } from '../frame/nextAction'
import { NextActionCard } from '../overview/NextActionCard'
import type { MissionDetail } from '../useMissionDetail'
import { ObservationExam } from './ObservationExam'
import { ObservationRow } from './ObservationRow'
import { countObservations, sortObservations } from './observationState'
import type { MissionFollowUpApi } from './useMissionFollowUp'

interface MissionClientReviewTabProps {
  mission: MissionDetail
  followUp: MissionFollowUpApi
  next: MissionAction
  /** Observation désignée par une notification. */
  initialAssessmentId?: string
  onGo: (target: ActionTarget) => void
  onRefetch: () => void
  onOpenControl: (assessmentId: string) => void
}

/** Observations du client sur les résultats transmis. L'équipe décide ; une absence de réponse ne bloque pas. */
export function MissionClientReviewTab({ mission, followUp, next, initialAssessmentId, onGo, onRefetch, onOpenControl }: MissionClientReviewTabProps): JSX.Element {
  const toast = useToast()
  const all = followUp.data?.observations ?? []
  const [openId, setOpenId] = useState<string | null>(null)
  const [reminding, setReminding] = useState(false)
  // La notification ne donne que le contrôle : on ouvre sa dernière observation, une seule fois.
  const [asked, setAsked] = useState(initialAssessmentId)
  const wanted = openId ?? all.find((o) => o.assessment_id === asked)?.id

  if (followUp.failed) return <div className="space-y-3"><ErrorAlert message="Les observations du client n’ont pas pu être chargées." /><button type="button" className={SECONDARY_BUTTON} onClick={followUp.refetch}>Réessayer</button></div>
  if (!followUp.data) return <LoadingSpinner />

  const open = (id: string | null): void => { setAsked(undefined); setOpenId(id) }
  const sorted = sortObservations(all)
  const counts = countObservations(all)
  const current = all.find((o) => o.id === wanted)
  if (current) {
    const decided = (decision: 'kept' | 'changed'): void => {
      toast.success(decision === 'kept' ? 'Conclusion maintenue' : 'Contrôle rouvert')
      open(sorted.find((o) => o.decision === null && o.id !== current.id)?.id ?? null)
      onRefetch()
    }
    return <ObservationExam mission={mission} observation={current} all={all} onBack={() => open(null)} onDecided={decided} onOpenControl={onOpenControl} />
  }

  const remind = async (): Promise<void> => {
    setReminding(true)
    const res = await invokeEdgeFunction('remind-client', { mission_id: mission.id, observations: true })
    setReminding(false)
    if (res.ok) toast.success('Rappel envoyé au client')
    else toast.error('Rappel non envoyé. Réessayez dans un instant.', res.error)
  }
  const active = mission.status === 'client_review'
  const due = mission.observations_due_date
  return (
    <div className="space-y-5">
      {active && next.target?.tab !== 'client_review' && <NextActionCard action={next} onGo={onGo} />}
      <section className={CARD}>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className={CARD_TITLE}>Observations du client</h2>
          {all.length > 0 && <span className="text-[13px] text-gray-700">{counts.total - counts.toExamine} {counts.total - counts.toExamine > 1 ? 'examinées' : 'examinée'} sur {counts.total}</span>}
        </div>
        <p className="mt-1 text-[13px] text-gray-700">
          {mission.results_sent_at && `Résultats transmis le ${longDate(mission.results_sent_at)}. `}
          {active && due && (isPast(due) ? `Le client pouvait répondre jusqu’au ${longDate(due)}. ` : `Le client peut répondre jusqu’au ${longDate(due)}. `)}
          Sa réponse n’est pas obligatoire pour clôturer.
        </p>
        {all.length === 0
          ? <p className="mt-4 rounded-lg bg-gray-50 p-4 text-[13px] text-gray-800">{active ? 'Aucune observation reçue pour le moment.' : 'Le client n’a envoyé aucune observation.'}</p>
          : <ul className="mt-2 divide-y divide-gray-200">{sorted.map((o) => <ObservationRow key={o.id} observation={o} all={all} onOpen={() => open(o.id)} />)}</ul>}
        {active && all.length === 0 && (
          <button type="button" disabled={reminding} onClick={() => void remind()} className={`${SECONDARY_BUTTON} mt-4 min-h-11`}>{reminding ? 'Envoi...' : 'Relancer le client'}</button>
        )}
      </section>
    </div>
  )
}
