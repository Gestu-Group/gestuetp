import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { supabase } from '../../../lib/supabase'
import type { ActionTarget, MissionAction } from '../frame/nextAction'
import type { MissionDetail } from '../useMissionDetail'
import type { MissionUserRole } from '../useMissionUserRole'
import { PlanDelivered } from './PlanDelivered'
import { PlanDraft } from './PlanDraft'
import { PlanTracking } from './PlanTracking'
import { planState } from './planModel'
import type { ActionPlanApi } from './useActionPlan'

interface MissionActionPlanTabProps {
  mission: MissionDetail
  role: MissionUserRole
  api: ActionPlanApi
  next: MissionAction
  onGo: (target: ActionTarget) => void
}

/** Propose les actions à la première ouverture. Rejouable : rien n'est créé deux fois. */
function usePreparation(missionId: string, needed: boolean, onPrepared: () => void): { failed: boolean; retry: () => void } {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const done = useRef(onPrepared)
  useEffect(() => { done.current = onPrepared }, [onPrepared])
  useEffect(() => {
    if (!needed) return
    let active = true
    setFailed(false)
    void supabase.rpc('prepare_action_plan', { p_mission_id: missionId }).then(({ data, error }) => {
      if (!active) return
      if (error) console.error('prepare_action_plan:', error.message)
      if (error || (data !== 'ok' && data !== 'sent')) setFailed(true)
      else done.current()
    })
    return () => { active = false }
  }, [missionId, needed, attempt])
  return { failed, retry: () => setAttempt((n) => n + 1) }
}

/** Plan d'action : préparé par l'équipe, puis suivi avec le client ou simplement remis. */
export function MissionActionPlanTab({ mission, role, api, next, onGo }: MissionActionPlanTabProps): JSX.Element {
  const { data, failed, refetch } = api
  const [params] = useSearchParams()
  const draft = data !== null && !data.plan?.sent_at
  const preparation = usePreparation(mission.id, draft && role.isPrivileged && !data.plan?.prepared_at, refetch)
  const openId = params.get('action')
  // Une notification peut mener à une réponse arrivée depuis le dernier chargement.
  const loadedFor = useRef(openId)
  useEffect(() => { if (openId && loadedFor.current !== openId) refetch(); loadedFor.current = openId }, [openId, refetch])

  if ((failed && !data) || preparation.failed) {
    return <div className="space-y-3"><ErrorAlert message="Le plan d’action ne se charge pas." /><button type="button" className={SECONDARY_BUTTON} onClick={failed && !data ? refetch : preparation.retry}>Réessayer</button></div>
  }
  if (!data) {
    return mission.status === 'closure' ? <LoadingSpinner /> : <EmptyState title="Le plan d’action viendra après la clôture" description="Il se prépare à partir des écarts retenus dans la mission." />
  }
  const state = planState(data)
  if (state.empty) return <EmptyState title="Aucun écart à corriger" description="La mission ne contient ni écart ni point d’attention : il n’y a pas de plan d’action à envoyer." />
  if (draft && !role.isPrivileged) {
    return <EmptyState title="Le plan d’action n’est pas encore envoyé" description="Le chef de mission et l’associé le relisent avant de l’envoyer au client." />
  }
  const view = state.phase === 'draft' ? <PlanDraft mission={mission} data={data} next={next} onGo={onGo} onRefetch={refetch} />
    : state.phase === 'delivered' ? <PlanDelivered mission={mission} data={data} next={next} canOpen={role.isPrivileged} onRefetch={refetch} />
      : <PlanTracking mission={mission} data={data} next={next} canDecide={role.isPrivileged} onGo={onGo} onRefetch={refetch} />
  // Une coupure ne remplace pas l'écran : ce qui est en cours de saisie reste en place.
  return (
    <div className="space-y-5">
      {failed && <div className="space-y-3"><ErrorAlert message="Cet écran n’est pas à jour : la connexion a été interrompue. Votre saisie reste affichée." /><button type="button" className={SECONDARY_BUTTON} onClick={refetch}>Réessayer</button></div>}
      {view}
    </div>
  )
}
