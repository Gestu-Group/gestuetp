import { LoadingSpinner } from '../../../../components/ui/LoadingSpinner'
import { laterTask, missionTasks, sortTasks, type TaskMission } from '../../home/clientTasks'
import { LaterSection } from '../../home/LaterSection'
import { MissionContactCard } from '../../home/MissionContactCard'
import { missionSteps } from '../../home/missionSteps'
import { MissionStepsCard } from '../../home/MissionStepsCard'
import { NextInterviewCard } from '../../home/NextInterviewCard'
import { TodoSection } from '../../home/TodoSection'
import type { ClientExchangesApi } from '../exchanges/useClientExchanges'
import { upcomingInterviews } from '../interviews'
import type { ClientPlanApi } from '../plan/useClientPlan'
import type { ClientResultsApi } from '../results/useClientResults'
import type { ClientMissionDetail } from '../useClientMissionDetail'

interface Props {
  mission: ClientMissionDetail
  permission: string | null
  /** Mêmes lectures que les autres onglets : la liste et les compteurs ne peuvent pas se contredire. */
  exchanges: ClientExchangesApi
  plan: ClientPlanApi
  results: ClientResultsApi
}

export function ClientMissionDashboardTab({ mission, permission, exchanges, plan, results }: Props): JSX.Element {
  const { documents, questionnaire, interviews } = exchanges
  const decides = mission.status === 'client_review'
  const loading = (!documents.loaded && !documents.error) || questionnaire.loading || plan.loading || (decides && results.loading)
    || (interviews.loading && interviews.interviews.length === 0)
  // Tant qu'une lecture manque, on ne peut pas dire « rien à faire ».
  if (loading) return <LoadingSpinner />

  const subject: TaskMission = { ...mission, permission: permission ?? 'viewer' }
  const actions = plan.error ? undefined : plan.cars
  const tasks = sortTasks(missionTasks(subject, {
    documents: documents.error ? undefined : documents.groups.toProvide,
    questionnaire: questionnaire.error || !questionnaire.exists ? undefined
      : { total: questionnaire.questions.length, remaining: questionnaire.remaining, dueDate: questionnaire.dueDate },
    pendingResults: results.error ? undefined : results.results.filter((r) => r.state === 'to_validate').length,
    actions,
  }))
  const later = laterTask(subject, actions)
  const failed = [
    plan.error && "votre plan d'action", questionnaire.error && 'votre questionnaire',
    decides && results.error && 'vos résultats à valider', documents.error && 'vos documents',
  ].filter((f): f is string => typeof f === 'string')
  const next = [...upcomingInterviews(interviews.interviews)]
    .sort((a, b) => `${a.scheduled_date} ${a.scheduled_time ?? '99'}`.localeCompare(`${b.scheduled_date} ${b.scheduled_time ?? '99'}`))[0] ?? null
  const retry = (): void => { exchanges.refetch(); plan.refetch(); results.refetch() }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-6">
        <TodoSection tasks={tasks} failed={failed} readOnly={subject.permission === 'viewer'} showContext={false} onRetry={retry} />
        <LaterSection tasks={later ? [later] : []} showContext={false} />
        <MissionStepsCard steps={missionSteps(mission)} endDate={mission.end_date} closed={mission.status === 'closure'} />
      </div>
      <div className="min-w-0 space-y-6">
        <NextInterviewCard interview={next} missionId={mission.id} failed={interviews.error} />
        <MissionContactCard contact={mission} />
      </div>
    </div>
  )
}
