import type { ClientTask } from './clientTasks'
import { CARD, HomeSection } from './HomeSection'
import { TaskRow } from './TaskRow'

/** Actions acceptées, à terminer à une date encore à venir : visibles sans gonfler « À faire ». */
export function LaterSection({ tasks, showContext }: { tasks: ClientTask[]; showContext?: boolean }): JSX.Element | null {
  if (tasks.length === 0) return null
  return (
    <HomeSection id="plus-tard" title="À réaliser plus tard">
      <ul className={`divide-y divide-gray-200 overflow-hidden ${CARD}`}>
        {tasks.map((task) => <TaskRow key={task.id} task={task} icon="later" showContext={showContext} />)}
      </ul>
    </HomeSection>
  )
}
