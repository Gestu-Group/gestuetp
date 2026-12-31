import { canAnswerQuestionnaire, dayLabel, isPast } from '../../missions/evidenceStatus'
import { actionDueDate } from '../../missions/action-plan/actionState'
import { hasClientReviewPhase } from '../../missions/mission-constants'
import type { CorrectiveActionRequest, MissionScopingNote } from '../../../types/database.types'
import type { ClientMission } from '../useClientMissions'
import type { RequestedDocument } from '../missions/exchanges/requestedDocuments'
import { isProofBack, needsClient, viewOf } from '../missions/plan/clientPlan'

export type TaskKind = 'plan' | 'proof' | 'questionnaire' | 'results' | 'documents' | 'directives' | 'evaluations'

export interface ClientTask {
  id: string
  kind: TaskKind
  /** Vide pour une demande qui ne dépend pas d'une mission (directive, évaluation). */
  missionId: string | null
  title: string
  /** Mission concernée, sinon une courte précision. */
  context: string
  /** Échéance en clair, ou ce que l'action débloque. */
  detail: string
  /** Date la plus proche, au format AAAA-MM-JJ. */
  due: string | null
  late: boolean
  button: string
  to: string
}

export type TaskAction = Pick<CorrectiveActionRequest, 'mission_id' | 'status' | 'verification_status' | 'deadline' | 'client_target_date' | 'response_due_date'>
export type TaskMission = Pick<ClientMission, 'id' | 'name' | 'status' | 'permission' | 'kind' | 'workflow_version' | 'workflow_disabled_steps' | 'client_id' | 'cabinet_id' | 'observations_due_date'>

/** Absent : la lecture a échoué ou n'est pas terminée, à ne pas confondre avec « rien à faire ». */
export interface MissionFacts {
  documents?: RequestedDocument[]
  questionnaire?: { total: number; remaining: number; dueDate: string | null }
  actions?: TaskAction[]
  /** Dernière note de cadrage partagée. */
  note?: NoteFacts | null
}

export type NoteFacts = Pick<MissionScopingNote, 'version' | 'approval_requested' | 'read_at' | 'response'>

const many = (n: number, one: string, more: string): string => (n > 1 ? `${n} ${more}` : `${n} ${one}`)
const earliest = (dates: (string | null)[]): string | null => dates.filter((d): d is string => d !== null).sort()[0] ?? null

function dueText(due: string | null, late: number, total: number): string {
  if (due === null) return 'Pas de date limite'
  if (late === 0) return total > 1 ? `Date la plus proche : ${dayLabel(due)}` : `Avant le ${dayLabel(due)}`
  return total > 1 ? `Dont ${late} en retard, date dépassée depuis le ${dayLabel(due)}` : `En retard, date dépassée depuis le ${dayLabel(due)}`
}

const canContribute = (m: TaskMission): boolean => m.permission === 'contributor' || m.permission === 'approver'

function group(mission: TaskMission, kind: TaskKind, title: string, dates: (string | null)[], button: string, query: string): ClientTask {
  const due = earliest(dates)
  const late = dates.filter(isPast).length
  return {
    id: `${kind}-${mission.id}-${query}`, kind, missionId: mission.id, title, context: mission.name, due, late: late > 0,
    detail: dueText(due, late, dates.length), button, to: `/client/missions/${mission.id}?onglet=${query}`,
  }
}

function actionTasks(mission: TaskMission, actions: TaskAction[]): ClientTask[] {
  const waiting = actions.filter(needsClient)
  const answers = waiting.filter((a) => viewOf(a) === 'a-repondre')
  const proofs = waiting.filter(isProofBack)
  const overdue = waiting.filter((a) => viewOf(a) === 'a-realiser' && !isProofBack(a))
  const tasks: ClientTask[] = []
  if (answers.length) tasks.push(group(mission, 'plan', `Répondre à ${many(answers.length, 'action corrective', 'actions correctives')}`, answers.map((a) => a.response_due_date), 'Répondre', 'plan-action&vue=a-repondre'))
  if (proofs.length) tasks.push(group(mission, 'proof', `Compléter la preuve de ${many(proofs.length, 'action', 'actions')}`, proofs.map(actionDueDate), 'Compléter', 'plan-action&vue=a-realiser'))
  if (overdue.length) tasks.push(group(mission, 'plan', `Terminer ${many(overdue.length, 'action', 'actions')} en retard`, overdue.map(actionDueDate), 'Ouvrir', 'plan-action&vue=a-realiser'))
  return tasks
}

/** Ce que le contact doit faire sur une mission, avec les mêmes règles que les onglets. Un lecteur n'a rien à faire. */
export function missionTasks(mission: TaskMission, facts: MissionFacts): ClientTask[] {
  if (!canContribute(mission)) return []
  const { documents, questionnaire, actions } = facts
  const tasks = actions ? actionTasks(mission, actions) : []
  if (questionnaire && questionnaire.remaining > 0 && canAnswerQuestionnaire(mission.status)) {
    const done = questionnaire.total - questionnaire.remaining
    const task = group(mission, 'questionnaire', done > 0 ? 'Terminer le questionnaire' : 'Répondre au questionnaire', [questionnaire.dueDate], done > 0 ? 'Continuer' : 'Commencer', 'echanges&rubrique=questionnaire')
    tasks.push({ ...task, detail: `${many(done, 'réponse', 'réponses')} sur ${questionnaire.total}. ${task.detail}` })
  }
  if (documents?.length && mission.status !== 'closure') {
    tasks.push(group(mission, 'documents', `Fournir ${many(documents.length, 'document', 'documents')}`, documents.map((d) => d.dueDate), 'Déposer', 'echanges&rubrique=documents'))
  }
  return tasks
}

/** Plan accepté et date encore à venir : à garder en tête, sans compter comme une action attendue. */
export function laterTask(mission: TaskMission, actions: TaskAction[] | undefined): ClientTask | null {
  if (!actions || !canContribute(mission)) return null
  const later = actions.filter((a) => viewOf(a) === 'a-realiser' && !needsClient(a))
  if (later.length === 0) return null
  return group(mission, 'plan', many(later.length, 'action à réaliser', 'actions à réaliser'), later.map(actionDueDate), 'Voir', 'plan-action&vue=a-realiser')
}

/** Résultats à lire, sans obligation de répondre : transmis par un auditeur, ou d'un contrôle clôturé par un régulateur. */
export function readingTask(mission: TaskMission): ClientTask | null {
  const observing = mission.status === 'client_review'
  if (!observing && (mission.status !== 'closure' || hasClientReviewPhase(mission))) return null
  const due = mission.observations_due_date
  return {
    id: `lire-${mission.id}`, kind: 'results', missionId: mission.id, title: 'Lire les résultats', context: mission.name, due: null, late: false,
    detail: !canContribute(mission) ? 'Consultation seulement'
      : !observing ? 'Vous pouvez adresser vos remarques'
        : due && !isPast(due) ? `Vous pouvez envoyer vos observations jusqu'au ${dayLabel(due)}` : 'Vous pouvez envoyer vos observations',
    button: 'Consulter', to: `/client/missions/${mission.id}?onglet=resultats`,
  }
}

/** Note de cadrage à lire, ou accord facultatif d'un approbateur. Rien une fois lue ou répondue. */
export function noteTask(mission: TaskMission, note: NoteFacts | null | undefined): ClientTask | null {
  if (!note || mission.status === 'closure' || mission.status === 'client_review') return null
  const asked = note.approval_requested && !note.response && mission.permission === 'approver'
  if (!asked && note.read_at) return null
  return {
    id: `note-${mission.id}`, kind: 'results', missionId: mission.id, title: 'Lire la note de cadrage', context: mission.name, due: null, late: false,
    detail: asked ? 'Vous pouvez donner votre accord, ou signaler un point à corriger' : 'Ce qui est prévu pour cette mission',
    button: 'Consulter', to: `/client/missions/${mission.id}/note`,
  }
}

export interface DirectiveRow {
  status: string
  verification_status: string
  due_date: string | null
  client_responded_at: string | null
  verified_at: string | null
}

/** Le régulateur attend une réponse, ou n'a pas retenu la dernière. Répondre de nouveau ne change pas `verification_status`. */
function isDirectiveOpen(d: DirectiveRow): boolean {
  if (d.verification_status !== 'pending' && d.verification_status !== 'rejected') return false
  if (d.status !== 'done') return true
  if (d.verification_status === 'pending') return false
  return !d.client_responded_at || !d.verified_at || new Date(d.client_responded_at) < new Date(d.verified_at)
}

export function directivesTask(rows: DirectiveRow[]): ClientTask[] {
  const open = rows.filter(isDirectiveOpen)
  if (open.length === 0) return []
  const dates = open.map((d) => d.due_date)
  const due = earliest(dates)
  const late = dates.filter(isPast).length
  return [{
    id: 'directives', kind: 'directives', missionId: null, title: `Répondre à ${many(open.length, 'directive', 'directives')}`, context: 'Demande de votre régulateur',
    due, late: late > 0, detail: dueText(due, late, open.length), button: 'Répondre', to: '/client/directives',
  }]
}

export function evaluationsTask(statuses: string[]): ClientTask[] {
  const open = statuses.filter((s) => s === 'self_assessment').length
  if (open === 0) return []
  return [{
    id: 'evaluations', kind: 'evaluations', missionId: null, title: `Compléter ${many(open, 'évaluation', 'évaluations')}`, context: 'Évaluation de votre sécurité',
    due: null, late: false, detail: 'Pas de date limite', button: 'Compléter', to: '/client/evaluations',
  }]
}

const rank = (t: ClientTask): number => (t.late ? 0 : t.due ? 1 : 2)

/** En retard, puis datées, puis sans date. */
export const sortTasks = (tasks: ClientTask[]): ClientTask[] =>
  [...tasks].sort((a, b) => rank(a) - rank(b) || (a.due ?? '').localeCompare(b.due ?? '') || a.context.localeCompare(b.context, 'fr'))

/** Phrase sous le titre de l'accueil. */
export function taskSummary(tasks: ClientTask[]): string {
  if (tasks.length === 0) return 'Vous êtes à jour.'
  const late = tasks.filter((t) => t.late).length
  if (tasks.length === 1) return late ? 'Une demande en retard vous attend.' : 'Une demande vous attend.'
  // « demandes » : une ligne peut réunir plusieurs actions correctives ou documents.
  const waiting = `${tasks.length} demandes vous attendent`
  return `${waiting}${late ? `, dont ${late} en retard` : ''}.`
}
