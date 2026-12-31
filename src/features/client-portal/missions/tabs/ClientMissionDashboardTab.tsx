import { LoadingSpinner } from '../../../../components/ui/LoadingSpinner'
import { laterTask, missionTasks, readingTask, sortTasks, type TaskMission } from '../../home/clientTasks'
import { CARD, HomeSection } from '../../home/HomeSection'
import { LaterSection } from '../../home/LaterSection'
import { NoteLinkCard } from '../note/NoteLinkCard'
import { MissionContactCard } from '../../home/MissionContactCard'
import { MilestonesCard } from '../../home/MilestonesCard'
import { missionSteps } from '../../home/missionSteps'
import { MissionStepsCard } from '../../home/MissionStepsCard'
import { NextInterviewCard } from '../../home/NextInterviewCard'
import { TaskRow } from '../../home/TaskRow'
import { TodoSection } from '../../home/TodoSection'
import type { ClientExchangesApi } from '../exchanges/useClientExchanges'
import { upcomingInterviews } from '../interviews'
import type { ClientPlanApi } from '../plan/useClientPlan'
import type { ClientMissionDetail } from '../useClientMissionDetail'

interface Props {
  mission: ClientMissionDetail
  permission: string | null
  /** Mêmes lectures que les autres onglets : la liste et les compteurs ne peuvent pas se contredire. */
  exchanges: ClientExchangesApi
  plan: ClientPlanApi
}

export function ClientMissionDashboardTab({ mission, permission, exchanges, plan }: Props): JSX.Element {
  const { documents, questionnaire, interviews } = exchanges
  const loading = (!documents.loaded && !documents.error) || questionnaire.loading || plan.loading
    || (interviews.loading && interviews.interviews.length === 0)
  // Tant qu'une lecture manque, on ne peut pas dire « rien à faire ».
  if (loading) return <LoadingSpinner />

  const subject: TaskMission = { ...mission, permission: permission ?? 'viewer' }
  const actions = plan.error ? undefined : plan.cars
  const tasks = sortTasks(missionTasks(subject, {
    documents: documents.error ? undefined : documents.groups.toProvide,
    questionnaire: questionnaire.error || !questionnaire.exists ? undefined
      : { total: questionnaire.questions.length, remaining: questionnaire.remaining, dueDate: questionnaire.dueDate },
    actions,
  }))
  const later = laterTask(subject, actions)
  const reading = readingTask(subject)
  const failed = [
    plan.error && "votre plan d'action", questionnaire.error && 'votre questionnaire',
    documents.error && 'vos documents',
  ].filter((f): f is string => typeof f === 'string')
  const next = [...upcomingInterviews(interviews.interviews)]
    .sort((a, b) => `${a.scheduled_date} ${a.scheduled_time ?? '99'}`.localeCompare(`${b.scheduled_date} ${b.scheduled_time ?? '99'}`))[0] ?? null
  const retry = (): void => { exchanges.refetch(); plan.refetch(); }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-6">
        <TodoSection tasks={tasks} failed={failed} readOnly={subject.permission === 'viewer'} showContext={false} onRetry={retry} />
        <LaterSection tasks={later ? [later] : []} showContext={false} />
        {reading && <HomeSection id="facultatif" title="Facultatif"><ul className={`overflow-hidden ${CARD}`}><TaskRow task={reading} icon="optional" showContext={false} /></ul></HomeSection>}
        <MissionStepsCard steps={missionSteps(mission)} endDate={mission.end_date} closed={mission.status === 'closure'} />
      </div>
      <div className="min-w-0 space-y-6">
        <NextInterviewCard interview={next} missionId={mission.id} failed={interviews.error} />
        <MilestonesCard mission={mission} />
        <NoteLinkCard missionId={mission.id} permission={subject.permission} open={mission.status !== 'closure'} />
        <MissionContactCard contact={mission} />
      </div>
    </div>
  )
}
