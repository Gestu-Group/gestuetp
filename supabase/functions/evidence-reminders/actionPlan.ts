/** Choix des rappels du plan d'action : aucun accès à la base, pour rester vérifiable isolément. */

export interface ActionToRemind {
  id: string
  mission_id: string
  status: string
  deadline: string | null
  client_target_date: string | null
  response_due_date: string | null
  mission: {
    name: string; client_id: string | null; cabinet_id: string; lead_auditor_id: string | null; associate_id: string | null
    mission_action_plans: { reminders: boolean } | null
  }
}

export interface DueAction {
  action: ActionToRemind
  /** Une réponse est attendue ; sinon, l'action est à terminer. */
  answer: boolean
  due: string
  late: boolean
  /** Change chaque semaine de retard, et avec l'échéance. */
  logType: string
}

const DAY = 86_400_000
/** Prévenu une semaine avant l'échéance d'une action ; trois jours avant celle d'une réponse, souvent plus courte. */
const BEFORE = { answer: 3, work: 7 }

export function dueAction(action: ActionToRemind, now: Date): DueAction | null {
  if (action.status !== 'open' && action.status !== 'in_progress') return null
  if (action.mission.mission_action_plans?.reminders === false) return null
  const answer = action.status === 'open'
  const due = answer ? action.response_due_date : action.client_target_date ?? action.deadline
  if (!due) return null
  const left = Math.round((Date.parse(due) - Date.parse(now.toISOString().slice(0, 10))) / DAY)
  if (left > (answer ? BEFORE.answer : BEFORE.work)) return null
  const step = left >= 0 ? 'before' : `late${Math.floor((-left - 1) / 7)}`
  return { action, answer, due, late: left < 0, logType: `action_${answer ? 'answer' : 'work'}_${due}_${step}` }
}

const some = (n: number, one: string, many: string): string => (n > 1 ? `${n} ${many}` : `une ${one}`)

/** Résumé sans constat ni nom d'action : le détail se lit après connexion. */
export function actionSummary(items: DueAction[]): { title: string; lines: string[] } {
  const count = (test: (i: DueAction) => boolean): number => items.filter(test).length
  const lines = [
    [count((i) => i.answer && i.late), 'réponse en retard', 'réponses en retard'],
    [count((i) => !i.answer && i.late), 'action en retard', 'actions en retard'],
    [count((i) => i.answer && !i.late), 'réponse attendue dans les prochains jours', 'réponses attendues dans les prochains jours'],
    [count((i) => !i.answer && !i.late), 'action à terminer dans la semaine', 'actions à terminer dans la semaine'],
  ] as const
  const late = count((i) => i.late)
  return {
    title: late > 0 ? 'Votre plan d\'action a du retard' : 'Votre plan d\'action : une échéance approche',
    lines: lines.filter(([n]) => n > 0).map(([n, one, many]) => some(n, one, many)),
  }
}
