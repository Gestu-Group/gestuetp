import { supabase } from '../../../lib/supabase'
import type { Question } from '../../../types/database.types'
import { canAnswerQuestionnaire } from '../../missions/evidenceStatus'
import type { QuestionnaireResponseData } from '../../missions/useMissionQuestionnaire'
import type { ClientMission } from '../useClientMissions'
import { askedQuestions, isAnswered, readAnswers } from '../missions/exchanges/questionnaireAnswers'
import { groupDocuments, type RequestRow } from '../missions/exchanges/requestedDocuments'
import { fetchClientInterviews, upcomingInterviews, type ClientInterview } from '../missions/interviews'
import type { DirectiveRow, MissionFacts, NoteFacts, TaskAction } from './clientTasks'

const PAGE = 1000

interface Page { data: unknown[] | null; error: { message: string } | null }

/** Toutes les lignes : une réponse coupée à 1000 lignes donnerait un compte trop bas. */
async function readAll<T>(name: string, page: (from: number, to: number) => PromiseLike<Page>): Promise<T[]> {
  const rows: unknown[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1)
    if (error) throw new Error(`${name}: ${error.message}`)
    rows.push(...(data ?? []))
    // Forme fixée par le select de chaque appel ci-dessous.
    if (!data || data.length < PAGE) return rows as T[]
  }
}

const byMission = <T extends { mission_id: string | null }>(rows: T[], id: string): T[] => rows.filter((r) => r.mission_id === id)

/** Faits utiles à l'accueil, par mission. Une lecture en échec laisse la valeur absente. */
export type FactsByMission = Map<string, MissionFacts>

export async function readDocuments(missions: ClientMission[], signal: AbortSignal): Promise<FactsByMission> {
  const ids = missions.filter((m) => m.status !== 'closure').map((m) => m.id)
  if (ids.length === 0) return new Map()
  const rows = await readAll<RequestRow & { mission_id: string }>('demandes', (from, to) => supabase.from('mission_evidence_requests')
    .select('id, mission_id, status, due_date, decline_reason, decline_justification, declined_at, auditor_response, auditor_decided_at, evidence_catalog(name, description, is_required, control_id, evidence_item_id)')
    .in('mission_id', ids).order('id').range(from, to).abortSignal(signal))
  return new Map(ids.map((id) => [id, { documents: groupDocuments(byMission(rows, id), [], id).toProvide }]))
}

interface InstanceRow { id: string; mission_id: string; due_date: string | null; questions: Question[] | null }

export async function readQuestionnaires(missions: ClientMission[], userId: string, signal: AbortSignal): Promise<FactsByMission> {
  const ids = missions.filter((m) => canAnswerQuestionnaire(m.status)).map((m) => m.id)
  if (ids.length === 0) return new Map()
  const instances = await readAll<InstanceRow>('questionnaires', (from, to) => supabase.from('questionnaire_instances')
    .select('id, mission_id, due_date, questions:snapshot->questions').in('mission_id', ids).order('id').range(from, to).abortSignal(signal))
  if (instances.length === 0) return new Map()
  const responses = await readAll<QuestionnaireResponseData>('réponses', (from, to) => supabase.from('questionnaire_responses')
    .select('id, instance_id, question_code, response, skip_reason, responded_by, is_prefilled, entered_by_auditor')
    .in('instance_id', instances.map((i) => i.id)).order('id').range(from, to).abortSignal(signal))
  return new Map(instances.map((instance) => {
    const answers = readAnswers(responses.filter((r) => r.instance_id === instance.id), userId)
    const asked = askedQuestions(instance.questions ?? [], answers)
    return [instance.mission_id, { questionnaire: { total: asked.length, remaining: asked.filter((q) => !isAnswered(answers.get(q.code))).length, dueDate: instance.due_date } }]
  }))
}

export async function readActions(missions: ClientMission[], signal: AbortSignal): Promise<FactsByMission> {
  const ids = missions.map((m) => m.id)
  if (ids.length === 0) return new Map()
  const rows = await readAll<TaskAction>('actions', (from, to) => supabase.from('corrective_action_requests')
    .select('mission_id, status, verification_status, deadline, client_target_date, response_due_date')
    .in('mission_id', ids).in('status', ['open', 'in_progress']).order('id').range(from, to).abortSignal(signal))
  return new Map(ids.map((id) => [id, { actions: byMission(rows, id) }]))
}

export async function readNotes(missionIds: string[], signal: AbortSignal): Promise<FactsByMission> {
  if (missionIds.length === 0) return new Map()
  const rows = await readAll<NoteFacts & { mission_id: string }>('notes', (from, to) => supabase.from('mission_scoping_notes')
    .select('mission_id, version, approval_requested, read_at, response').in('mission_id', missionIds).order('version', { ascending: false }).order('id').range(from, to).abortSignal(signal))
  return new Map(missionIds.map((id) => [id, { note: byMission(rows, id)[0] ?? null }]))
}

export interface HomeInterview extends ClientInterview { mission: ClientMission }

export async function readNextInterview(missions: ClientMission[], signal: AbortSignal): Promise<HomeInterview | null> {
  const lists = await Promise.all(missions.filter((m) => m.status !== 'closure').map(async (mission) =>
    upcomingInterviews(await fetchClientInterviews(mission.id, signal)).map((i) => ({ ...i, mission }))))
  const when = (i: HomeInterview): string => `${i.scheduled_date} ${i.scheduled_time ?? '99'}`
  return lists.flat().sort((a, b) => when(a).localeCompare(when(b)))[0] ?? null
}

export async function readDirectives(signal: AbortSignal): Promise<DirectiveRow[]> {
  return readAll<DirectiveRow>('directives', (from, to) => supabase.from('risk_treatment_actions')
    .select('status, verification_status, due_date, client_responded_at, verified_at').eq('origin', 'supervisor_directive').order('id').range(from, to).abortSignal(signal))
}

export async function readEvaluations(signal: AbortSignal): Promise<string[]> {
  const { data, error } = await supabase.rpc('get_my_vendor_self_assessments').abortSignal(signal)
  if (error) throw new Error(`get_my_vendor_self_assessments: ${error.message}`)
  return (data ?? []).map((e) => e.status)
}
