import { useAuth } from '../../../hooks/useAuth'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { useVocab } from '../../edition/useVocab'
import { hasClientReviewPhase } from '../../missions/mission-constants'
import { readingTask, taskSummary, type ClientTask } from './clientTasks'
import { FirstSteps } from './FirstSteps'
import { HomeMissions } from './HomeMissions'
import { CARD, HomeSection } from './HomeSection'
import { HomeError, HomeWithoutMission } from './HomeUnavailable'
import { LaterSection } from './LaterSection'
import { LatestNews } from './LatestNews'
import { MissionContactCard } from './MissionContactCard'
import { NextInterviewCard } from './NextInterviewCard'
import { TaskRow } from './TaskRow'
import { TodoSection } from './TodoSection'
import { useClientHome, type ClientHomeApi } from './useClientHome'

/** Accueil du portail : ce que le client doit faire, sur toutes ses missions. */
export function ClientHomePage(): JSX.Element {
  const { profile } = useAuth()
  const home = useClientHome()
  const known = !home.loading && !home.error
  const readOnly = home.missions.length > 0 && home.missions.every((m) => m.permission === 'viewer')
  const summary = !known ? null
    : home.failed.length > 0 ? "Une partie de vos actions ne s'affiche pas."
      : home.missions.length === 0 && home.tasks.length === 0 ? 'Bienvenue dans votre espace.'
        : readOnly && home.tasks.length === 0 ? 'Vous suivez vos missions en consultation.' : taskSummary(home.tasks)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Bonjour {profile?.first_name}</h1>
        {summary && <p className="mt-1 text-[14px] text-gray-600">{summary}</p>}
      </div>
      {home.error ? <HomeError onRetry={home.refetch} /> : home.loading ? <LoadingSpinner /> : <HomeContent home={home} readOnly={readOnly} />}
    </div>
  )
}

function HomeContent({ home, readOnly }: { home: ClientHomeApi; readOnly: boolean }): JSX.Element {
  const vocab = useVocab()
  const { missions, tasks, later, failed, interview } = home
  if (missions.length === 0 && tasks.length === 0 && failed.length === 0) return <HomeWithoutMission provider={`votre ${vocab.providerTerm}`} />

  const only = missions.length === 1 ? missions[0] : null
  const starting = only !== null && (only.status === 'initialization' || only.status === 'scoping')
  // Un contrôle clôturé suffit : les plus anciens restent dans la liste des missions.
  const byDate = [...missions].sort((a, b) => (b.end_date ?? '').localeCompare(a.end_date ?? ''))
  const lastClosed = byDate.find((m) => m.status === 'closure' && readingTask(m) !== null)
  const reading = byDate.filter((m) => m.status === 'client_review' || m === lastClosed).map(readingTask).filter((t): t is ClientTask => t !== null)
  const optional = [...home.notes, ...reading]

  return (
    <>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <TodoSection tasks={tasks} failed={failed} readOnly={readOnly} onRetry={home.refetch} />
          <LaterSection tasks={later} />
          {optional.length > 0 && (
            <HomeSection id="facultatif" title="Facultatif">
              <ul className={`divide-y divide-gray-200 overflow-hidden ${CARD}`}>{optional.map((t) => <TaskRow key={t.id} task={t} icon="optional" />)}</ul>
            </HomeSection>
          )}
          {starting && <FirstSteps asksDecision={hasClientReviewPhase(only)} />}
        </div>
        <div className="min-w-0 space-y-6">
          {(interview !== null || home.interviewFailed) && (
            <NextInterviewCard interview={interview} missionId={interview?.mission.id ?? null} missionName={interview?.mission.name} failed={home.interviewFailed} />
          )}
          {only && <MissionContactCard contact={only} />}
          <LatestNews />
        </div>
      </div>
      {missions.length > 0 && <HomeMissions missions={missions} tasks={tasks} later={later} complete={failed.length === 0} />}
    </>
  )
}
