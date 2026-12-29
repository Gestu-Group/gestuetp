import type { ClientTask } from './clientTasks'
import { CalmCard } from './CalmCard'
import { CARD, HomeSection } from './HomeSection'
import { MissingTasksNotice } from './MissingTasksNotice'
import { TaskRow } from './TaskRow'

interface TodoSectionProps {
  tasks: ClientTask[]
  /** Rubriques illisibles : on ne dit jamais « rien à faire » dans ce cas. */
  failed: string[]
  readOnly: boolean
  showContext?: boolean
  onRetry: () => void
}

/** « À faire » : la même liste sur l'accueil et dans chaque mission. */
export function TodoSection({ tasks, failed, readOnly, showContext, onRetry }: TodoSectionProps): JSX.Element {
  return (
    <HomeSection id="a-faire" title="À faire" count={tasks.length}>
      {failed.length > 0 && <MissingTasksNotice failed={failed} onRetry={onRetry} />}
      {tasks.length > 0 ? (
        <ul className={`divide-y divide-gray-200 overflow-hidden ${CARD}`}>
          {tasks.map((task, i) => <TaskRow key={task.id} task={task} primary={i === 0} showContext={showContext} />)}
        </ul>
      ) : failed.length > 0 ? null : readOnly ? (
        <CalmCard title="Aucune action ne vous est demandée">
          Votre rôle vous permet de consulter l&apos;avancement et les résultats. Pour participer, demandez à l&apos;équipe d&apos;audit de changer votre rôle.
        </CalmCard>
      ) : (
        <CalmCard title="Rien à faire pour le moment">Vous serez prévenu dès qu&apos;une réponse sera attendue de votre part.</CalmCard>
      )}
    </HomeSection>
  )
}
