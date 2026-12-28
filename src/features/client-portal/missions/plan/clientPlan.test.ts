import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { answerProblems, isAnswerLate, isSentBack, viewOf } from './clientPlan'

const answer = { action: 'Tester', targetDate: '2027-03-01', delayReason: '', responsibleId: '', rootCause: '' }

describe('plan d’action du client', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-10T10:00:00Z')) })
  afterEach(() => { vi.useRealTimers() })

  it('range chaque action dans une seule liste', () => {
    expect(['open', 'client_responded', 'verified', 'closed'].map((status) => viewOf({ status: status as 'open' })))
      .toEqual(['a-repondre', 'en-examen', 'terminees', 'terminees'])
  })
  it('distingue une action renvoyée d’une action rouverte après acceptation', () => {
    const at = { status: 'open' as const, verified_at: '2027-01-02' }
    expect(isSentBack({ ...at, verification_status: 'pending' })).toBe(true)
    expect(isSentBack({ ...at, verification_status: 'rejected' })).toBe(true)
    expect(isSentBack({ ...at, verification_status: 'accepted' })).toBe(false)
    expect(isSentBack({ ...at, verified_at: null, verification_status: 'pending' })).toBe(false)
  })
  it('compte une réponse en retard seulement si elle est attendue', () => {
    expect(isAnswerLate({ status: 'open', response_due_date: '2027-01-09' })).toBe(true)
    expect(isAnswerLate({ status: 'open', response_due_date: '2027-01-10' })).toBe(false)
    expect(isAnswerLate({ status: 'client_responded', response_due_date: '2027-01-09' })).toBe(false)
  })
  it('demande un motif seulement après l’échéance', () => {
    expect(answerProblems(answer, '2027-03-01')).toEqual({})
    expect(Object.keys(answerProblems(answer, '2027-02-28'))).toEqual(['delayReason'])
    expect(answerProblems({ ...answer, delayReason: 'Livraison' }, '2027-02-28')).toEqual({})
    expect(Object.keys(answerProblems({ ...answer, action: ' ', targetDate: '' }, null))).toEqual(['action', 'targetDate'])
    expect(Object.keys(answerProblems({ ...answer, targetDate: '2027-01-09' }, null))).toEqual(['targetDate'])
  })
})
