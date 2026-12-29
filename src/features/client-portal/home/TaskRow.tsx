import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Check, ClipboardCheck, FileCheck2, MessageSquare, PencilLine, ShieldAlert, Upload } from 'lucide-react'
import type { ClientTask, TaskKind } from './clientTasks'

const ICONS: Record<TaskKind | 'later' | 'optional', ReactNode> = {
  plan: <PencilLine size={18} />, proof: <FileCheck2 size={18} />, questionnaire: <ClipboardCheck size={18} />, results: <Check size={18} />,
  documents: <Upload size={18} />, directives: <ShieldAlert size={18} />, evaluations: <ClipboardCheck size={18} />,
  later: <CalendarDays size={18} />, optional: <MessageSquare size={18} />,
}

interface TaskRowProps {
  task: ClientTask
  icon?: 'later' | 'optional'
  /** La plus urgente porte le bouton plein. */
  primary?: boolean
  showContext?: boolean
}

export function TaskRow({ task, icon, primary = false, showContext = true }: TaskRowProps): JSX.Element {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:flex-nowrap md:px-5">
      <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-[10px] ${task.late ? 'bg-red-50 text-red-700' : 'bg-forest-50 text-forest-700'}`}>
        {ICONS[icon ?? task.kind]}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-[14px] font-semibold text-gray-900">{task.title}</h3>
        {showContext && <p className="mt-0.5 break-words text-[13px] text-gray-700">{task.context}</p>}
        <p className={`mt-0.5 text-[13px] ${task.late ? 'font-semibold text-red-700' : 'text-gray-600'}`}>{task.detail}</p>
      </div>
      <Link
        to={task.to}
        aria-label={`${task.button} : ${task.title}, ${task.context}`}
        className={`inline-flex min-h-11 w-full items-center justify-center rounded-lg border px-4 text-[13.5px] font-semibold sm:w-32 ${
          primary ? 'border-forest-700 bg-forest-700 text-white hover:bg-forest-900' : 'border-gray-400 bg-white text-gray-800 hover:border-forest-700 hover:bg-forest-50'}`}
      >
        {task.button}
      </Link>
    </li>
  )
}
