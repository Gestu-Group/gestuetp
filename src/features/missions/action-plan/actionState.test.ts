import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { actionDueDate, isActionLate, isAfterDeadline } from './actionState'

const action = { status: 'open', deadline: '2026-12-31', client_target_date: null as string | null }

describe('échéance d’une action corrective', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-01T10:00:00Z')) })
  afterEach(() => { vi.useRealTimers() })

  it('ne retient la date du client qu’une fois acceptée', () => {
    const proposed = { ...action, client_target_date: '2027-06-30' }
    expect(actionDueDate({ ...proposed, status: 'client_responded' })).toBe('2026-12-31')
    expect(isActionLate({ ...proposed, status: 'client_responded' })).toBe(true)
    for (const status of ['in_progress', 'proof_submitted', 'verified']) expect(actionDueDate({ ...proposed, status })).toBe('2027-06-30')
    expect(isActionLate({ ...proposed, status: 'in_progress' })).toBe(false)
    expect(isActionLate({ ...action, status: 'proof_submitted' })).toBe(true)
  })
  it('ne compte pas une action terminée, ni le jour même', () => {
    expect(isActionLate({ ...action, status: 'verified' })).toBe(false)
    expect(isActionLate({ ...action, status: 'closed' })).toBe(false)
    expect(isActionLate({ ...action, deadline: '2027-01-01' })).toBe(false)
    expect(isActionLate({ ...action, deadline: null })).toBe(false)
  })
  it('repère une date proposée après l’échéance', () => {
    expect(isAfterDeadline({ ...action, client_target_date: '2027-01-02' })).toBe(true)
    expect(isAfterDeadline({ ...action, client_target_date: '2026-12-31' })).toBe(false)
    expect(isAfterDeadline({ deadline: null, client_target_date: '2027-01-02' })).toBe(false)
  })
})
