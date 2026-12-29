import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../../lib/supabase', () => ({ supabase: {} }))
import { interviewCalendar } from './interviewCalendar'
import { askedQuestions, canEdit, isAnswered, readAnswers } from './questionnaireAnswers'
import { groupDocuments, type FileRow, type RequestRow } from './requestedDocuments'
import type { Question } from '../../../../types/database.types'
import type { QuestionnaireResponseData } from '../../../missions/useMissionQuestionnaire'
import type { ClientInterview } from '../interviews'

const request = (id: string, name: string, more: Partial<RequestRow> = {}): RequestRow => ({
  id, status: 'pending', due_date: null, decline_reason: null, decline_justification: null, declined_at: null, auditor_response: null, auditor_decided_at: null,
  evidence_catalog: { name, description: null, is_required: false, control_id: `k-${id}`, evidence_item_id: null }, ...more,
})
const file = (id: string, more: Partial<FileRow> = {}): FileRow => ({
  id, file_name: `${id}.pdf`, file_path: `missions/m/client/u/${id}.pdf`, description: null, evidence_item_id: null, evidence_request_id: null, created_at: '2026-12-20', ...more,
})

describe('documents demandés', () => {
  it('regroupe les demandes du même document et vise celle qui attend une autre version', () => {
    const { toProvide } = groupDocuments([request('a', 'PSSI', { due_date: '2027-01-20' }), request('b', 'PSSI', { status: 'reissued', due_date: '2027-01-10' })], [], 'm')
    expect(toProvide).toHaveLength(1)
    expect(toProvide[0]).toMatchObject({ controls: 2, status: 'reissued', targetId: 'b', dueDate: '2027-01-10', awaitedIds: ['a', 'b'] })
  })
  it('rattache les fichiers et garde à part ceux du client sans demande', () => {
    const { sent, loose } = groupDocuments([request('a', 'PSSI', { status: 'uploaded' })],
      [file('1', { evidence_request_id: 'a' }), file('2', { description: '[EVIDENCE:PSSI]' }), file('3'), file('4', { file_path: 'missions/m/equipe.pdf' })], 'm')
    expect(sent[0].files.map((f) => f.id)).toEqual(['1', '2'])
    expect(loose.map((f) => f.id)).toEqual(['3'])
  })
})

const response = (code: string, value: unknown, more: Partial<QuestionnaireResponseData> = {}): QuestionnaireResponseData => ({
  id: code, instance_id: 'i', question_code: code, response: { value }, responded_by: 'autre', evidence_type: null, source_documents: null, ai_confidence: null,
  skip_reason: null, is_prefilled: false, entered_by_auditor: false, created_at: '', updated_at: '', ...more,
})
const question = (code: string, show_if: Question['show_if'] = null): Question => ({
  id: code, template_id: 't', code, text: code, description: null, question_type: 'boolean', options: null, is_required: false, sort_order: 1, show_if, created_at: '', updated_at: '',
})

describe('cas particuliers', () => {
  it('garde à fournir un document décliné pour une partie seulement des contrôles', () => {
    const { toProvide, unavailable } = groupDocuments([request('a', 'PSSI', { status: 'declined_by_client', declined_at: '2026-12-20' }), request('b', 'PSSI')], [], 'm')
    expect(toProvide.map((d) => d.awaitedIds)).toEqual([['b']])
    expect(unavailable).toEqual([])
  })
  it('compte une seule fois un fichier rattaché après coup', () => {
    const { loose } = groupDocuments([request('a', 'PSSI', { status: 'uploaded' })],
      [file('2', { file_path: 'missions/m/client/u/1.pdf', evidence_request_id: 'a' }), file('1')], 'm')
    expect(loose).toEqual([])
  })
})

describe('réponses au questionnaire', () => {
  it('suit la règle de la base pour modifier une réponse', () => {
    const answers = readAnswers([
      response('moi', 'Oui', { responded_by: 'u' }), response('collegue', 'Oui'), response('inconnu', null, { skip_reason: 'unknown' }),
      response('reprise', 'Oui', { is_prefilled: true }), response('equipe', 'Oui', { responded_by: 'u', entered_by_auditor: true }),
    ], 'u')
    expect(['moi', 'collegue', 'inconnu', 'reprise', 'equipe', 'nouvelle'].map((c) => canEdit(answers.get(c)))).toEqual([true, false, true, true, false, true])
    expect(isAnswered(answers.get('inconnu'))).toBe(false)
  })
  it('pose une question conditionnelle seulement si la réponse correspond', () => {
    const list = [question('A'), question('B', { question_code: 'A', operator: 'equals', value: true })]
    const asked = (value: unknown): string[] => askedQuestions(list, readAnswers([response('A', value)], 'u')).map((q) => q.code)
    expect(asked('Oui')).toEqual(['A', 'B'])
    expect(asked(true)).toEqual(['A', 'B'])
    expect(asked('Non')).toEqual(['A'])
    const passed = readAnswers([response('A', null, { skip_reason: 'no_object' })], 'u')
    expect(askedQuestions([question('A'), question('B', { question_code: 'A', operator: 'truthy' })], passed).map((q) => q.code)).toEqual(['A'])
  })
  it('pose la question quand celle dont elle dépend a été retirée', () => {
    expect(askedQuestions([question('B', { question_code: 'A', operator: 'equals', value: true })], new Map())).toHaveLength(1)
  })
})

describe('fichier d’agenda', () => {
  const interview: ClientInterview = {
    id: 'i', title: 'Accès, comptes; droits', scheduled_date: '2027-01-06', scheduled_time: '23:30:00', duration_minutes: 90, location: 'é'.repeat(60),
    status: 'scheduled', auditor_name: null, topics: [], reschedule_requested_at: null,
  }
  it('garde l’heure annoncée, passe minuit et protège les séparateurs', () => {
    const text = interviewCalendar(interview)
    expect(text).toContain('DTSTART:20270106T233000\r\n')
    expect(text).toContain('DTEND:20270107T010000\r\n')
    expect(text).toContain('SUMMARY:Accès\\, comptes\\; droits')
    expect(text.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true)
  })
  it('occupe la journée sans heure prévue', () => {
    expect(interviewCalendar({ ...interview, scheduled_time: null })).toContain('DTSTART;VALUE=DATE:20270106')
  })
})
