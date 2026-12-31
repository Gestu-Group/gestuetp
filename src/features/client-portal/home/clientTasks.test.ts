import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RequestedDocument } from '../missions/exchanges/requestedDocuments'
import { directivesTask, evaluationsTask, laterTask, missionTasks, noteTask, readingTask, sortTasks, taskSummary, type TaskAction, type DirectiveRow, type TaskMission } from './clientTasks'
import { missionSteps } from './missionSteps'

const mission = (o: Partial<TaskMission> = {}): TaskMission => ({
  id: 'm1', name: 'Audit 2027', status: 'fieldwork', permission: 'approver', kind: 'audit', workflow_version: null, workflow_disabled_steps: [], client_id: 'cl', cabinet_id: 'ca', observations_due_date: null, ...o,
})
const action = (o: Partial<TaskAction> = {}): TaskAction => ({
  mission_id: 'm1', status: 'open', verification_status: 'pending', deadline: null, client_target_date: null, response_due_date: null, ...o,
})
// Seule la date limite compte ici.
const doc = (dueDate: string | null): RequestedDocument => ({ dueDate } as RequestedDocument)

describe('actions du client', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2027, 0, 10, 12)) })
  afterEach(() => { vi.useRealTimers() })

  it('ne demande rien à un lecteur', () => {
    const viewer = mission({ permission: 'viewer', status: 'client_review' })
    expect(missionTasks(viewer, { documents: [doc(null)], actions: [action()] })).toEqual([])
    expect(laterTask(viewer, [action({ status: 'in_progress', deadline: '2027-03-01' })])).toBeNull()
  })
  it('propose la note de cadrage une seule fois, sans rien exiger', () => {
    const note = { version: 1, approval_requested: true, read_at: '2027-01-02', response: null }
    expect(noteTask(mission({ status: 'scoping' }), note)?.to).toBe('/client/missions/m1/note')
    expect(noteTask(mission({ status: 'scoping' }), { ...note, response: 'agreed' })).toBeNull()
    expect(noteTask(mission({ permission: 'viewer' }), note)).toBeNull()
    expect(noteTask(mission({ permission: 'viewer' }), { ...note, read_at: null })?.detail).toBe('Ce qui est prévu pour cette mission')
    expect(noteTask(mission({ status: 'closure' }), { ...note, read_at: null })).toBeNull()
    expect(noteTask(mission(), null)).toBeNull()
  })
  it('propose de lire les résultats sans rien exiger', () => {
    const observing = mission({ status: 'client_review', observations_due_date: '2027-01-20' })
    expect(missionTasks(observing, {})).toEqual([])
    expect(readingTask(observing)?.detail).toBe("Vous pouvez envoyer vos observations jusqu'au 20 janvier 2027")
    expect(readingTask({ ...observing, observations_due_date: '2027-01-02' })?.detail).toBe('Vous pouvez envoyer vos observations')
    expect(readingTask({ ...observing, permission: 'viewer' })?.detail).toBe('Consultation seulement')
    expect(readingTask(mission({ status: 'closure' }))).toBeNull()
    expect(readingTask(mission({ status: 'closure', workflow_version: 'controle' }))?.detail).toBe('Vous pouvez adresser vos remarques')
  })
  it('sépare les actions à répondre, à compléter, en retard et à venir', () => {
    const actions = [
      action({ response_due_date: '2027-01-08' }), action({ response_due_date: '2027-01-20' }), action({ status: 'client_responded' }),
      action({ status: 'in_progress', verification_status: 'rejected', deadline: '2027-02-01' }),
      action({ status: 'in_progress', verification_status: 'accepted', client_target_date: '2027-01-05' }),
      action({ status: 'in_progress', verification_status: 'accepted', client_target_date: '2027-03-01' }),
    ]
    const tasks = missionTasks(mission({ status: 'closure' }), { actions })
    expect(tasks.map((t) => [t.title, t.late])).toEqual([['Répondre à 2 actions correctives', true], ['Compléter la preuve de 1 action', false], ['Terminer 1 action en retard', true]])
    expect(tasks[0].detail).toBe('Dont 1 en retard, date dépassée depuis le 8 janvier 2027')
    expect(laterTask(mission(), actions)).toMatchObject({ title: '1 action à réaliser', late: false, due: '2027-03-01' })
  })
  it('suit la fermeture du questionnaire et de la mission', () => {
    const questionnaire = { total: 40, remaining: 12, dueDate: '2027-01-15' }
    expect(missionTasks(mission(), { questionnaire })[0]).toMatchObject({ title: 'Terminer le questionnaire', detail: '28 réponses sur 40. Avant le 15 janvier 2027' })
    expect(missionTasks(mission({ status: 'internal_review' }), { questionnaire })).toEqual([])
    expect(missionTasks(mission(), { questionnaire: { ...questionnaire, remaining: 0 } })).toEqual([])
    expect(missionTasks(mission({ status: 'closure' }), { documents: [doc(null)] })).toEqual([])
  })
  it('une date limite est encore bonne le jour même', () => {
    expect(missionTasks(mission(), { documents: [doc('2027-01-10')] })[0].late).toBe(false)
    expect(missionTasks(mission(), { documents: [doc('2027-01-09')] })[0].late).toBe(true)
  })
  it('compte les directives et les évaluations qui attendent une réponse', () => {
    const row = (status: string, verification_status: string, client_responded_at = '2027-01-02T10:00:00Z'): DirectiveRow =>
      ({ status, verification_status, due_date: null, client_responded_at, verified_at: '2027-01-05T10:00:00Z' })
    expect(directivesTask([row('todo', 'pending'), row('done', 'pending'), row('done', 'rejected'), row('done', 'verified')])[0].title).toBe('Répondre à 2 directives')
    expect(directivesTask([row('done', 'verified'), row('done', 'rejected', '2027-01-06T10:00:00Z')])).toEqual([])
    expect(evaluationsTask(['self_assessment', 'soumise'])[0].title).toBe('Compléter 1 évaluation')
  })
  it('classe : en retard, datées, sans date', () => {
    const m = mission({ status: 'client_review' })
    const tasks = [
      ...missionTasks(m, { documents: [doc(null)] }),
      ...missionTasks(m, { actions: [action({ response_due_date: '2027-01-20' })] }), ...missionTasks({ ...m, id: 'm2' }, { actions: [action({ response_due_date: '2027-01-02' })] }),
    ]
    expect(sortTasks(tasks).map((t) => `${t.kind}-${t.missionId}`)).toEqual(['plan-m2', 'plan-m1', 'documents-m1'])
    expect(taskSummary(tasks)).toBe('3 demandes vous attendent, dont 1 en retard.')
    expect(taskSummary(sortTasks(tasks).slice(0, 1))).toBe('Une demande en retard vous attend.')
    expect(taskSummary([])).toBe('Vous êtes à jour.')
  })
  it('montre les vraies étapes de chaque parcours', () => {
    expect(missionSteps(mission({ status: 'client_review' }))).toMatchObject({ current: 4, labels: expect.arrayContaining(['Observations client']) })
    const control = missionSteps(mission({ status: 'closure', workflow_version: 'controle' }))
    expect([control.labels.length, control.labels[control.current], control.labels.includes('Observations client')]).toEqual([6, 'Clôture', false])
    expect(missionSteps(mission({ status: 'initialization' })).current).toBe(0)
  })
})
