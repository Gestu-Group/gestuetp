import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { ActionTarget, MissionAction } from '../frame/nextAction'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { NextActionCard } from '../overview/NextActionCard'
import type { MissionDetail } from '../useMissionDetail'
import { PlanFiles } from './PlanFiles'
import { PlanProgressCard } from './PlanProgressCard'
import { RemindersCard } from './RemindersCard'
import { TeamActionExam } from './TeamActionExam'
import { TrackedActions } from './TrackedActions'
import { byPriority, countActions, parsePlanView, planViewOf, type PlanData } from './planModel'
import { usePlanDraft } from './usePlanDraft'
import { usePlanExportSource } from './usePlanExportSource'

interface PlanTrackingProps {
  mission: MissionDetail
  data: PlanData
  next: MissionAction
  /** Le chef de mission et l'associé se prononcent ; les autres suivent. */
  canDecide: boolean
  onGo: (target: ActionTarget) => void
  onRefetch: () => void
}

/** Plan envoyé : ce qui attend l'équipe, ce qui attend le client, ce qui est terminé. La vue et l'action ouverte sont dans l'adresse. */
export function PlanTracking({ mission, data, next, canDecide, onGo, onRefetch }: PlanTrackingProps): JSX.Element {
  const [params, setParams] = useSearchParams()
  const draft = usePlanDraft(mission.id, onRefetch)
  const source = usePlanExportSource(mission, data.plan?.sent_at ?? null)
  const counts = countActions(data.cars)
  const view = parsePlanView(params.get('vue')) ?? (counts.toExamine > 0 ? 'a-examiner' : counts.withClient > 0 ? 'client' : 'terminees')
  const opened = data.cars.find((c) => c.id === params.get('action'))
  const go = (changes: { action?: string; vue?: string }): void => setParams({ tab: 'action_plan', ...changes })
  // Après une action, le clavier revient sur la liste et non en haut de la page.
  const wasOpen = useRef(false)
  useEffect(() => {
    if (wasOpen.current && !opened) document.getElementById('plan-actions')?.focus()
    wasOpen.current = Boolean(opened)
  }, [opened])

  if (opened) {
    return <TeamActionExam key={opened.id} mission={mission} car={opened} canDecide={canDecide} onBack={() => go({ vue: planViewOf(opened) })} onDecided={() => { onRefetch(); go({}) }} onRefetch={onRefetch} />
  }
  const first = data.cars.filter((c) => planViewOf(c) === 'a-examiner').sort(byPriority)[0]
  const start = (target: ActionTarget): void => { if (target.tab !== 'action_plan') onGo(target); else if (first) go({ action: first.id, vue: 'a-examiner' }); else go({ vue: 'client' }) }
  return (
    <div className="space-y-5">
      <NextActionCard action={next} onGo={start} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <TrackedActions mission={mission} cars={data.cars} counts={counts} view={view} canDecide={canDecide} onView={(vue) => go({ vue })} onOpen={(action) => go({ action, vue: view })} onRefetch={onRefetch} />
        <div className="space-y-5">
          <PlanProgressCard counts={counts} onLate={() => go({ vue: 'client' })} />
          <RemindersCard enabled={data.plan?.reminders ?? true} draft={draft} canChange={canDecide} />
          <section className={`${CARD} space-y-3`}><h2 className={CARD_TITLE}>Partager l&rsquo;avancement</h2><PlanFiles source={source} cars={data.cars} /></section>
        </div>
      </div>
    </div>
  )
}
