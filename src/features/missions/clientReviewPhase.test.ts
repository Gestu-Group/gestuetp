import { describe, expect, it } from 'vitest'
import { hasClientReviewPhase } from './mission-constants'

describe('étape des observations du client', () => {
  it('existe sur une mission du parcours audit', () => {
    expect(hasClientReviewPhase({ workflow_version: 'audit', kind: 'audit' })).toBe(true)
  })
  it('n’existe pas si les résultats ne sont pas transmis', () => {
    expect(hasClientReviewPhase({ workflow_version: 'controle', kind: 'audit' })).toBe(false)
    expect(hasClientReviewPhase({ kind: 'continuous_supervision' })).toBe(false)
    expect(hasClientReviewPhase({ workflow_disabled_steps: ['client_review'] })).toBe(false)
    expect(hasClientReviewPhase({ client_id: 'a', cabinet_id: 'a' })).toBe(false)
  })
})
