import { describe, it, expect } from 'vitest'
import { isActionable } from './reviewQueue'

describe('isActionable', () => {
  it('le chef relit, puis l’associé, y compris après une observation du client', () => {
    for (const status of ['fieldwork', 'internal_review', 'client_review']) {
      expect(isActionable({ status: 'submitted' }, 'lead_review', { status })).toBe(true)
      expect(isActionable({ status: 'in_review' }, 'associate_review', { status })).toBe(true)
      expect(isActionable({ status: 'submitted' }, 'associate_review', { status })).toBe(false)
      expect(isActionable({ status: 'in_review' }, 'lead_review', { status })).toBe(false)
    }
  })

  it('plus aucune décision après la clôture', () => {
    expect(isActionable({ status: 'submitted' }, 'lead_review', { status: 'closure' })).toBe(false)
  })
})
