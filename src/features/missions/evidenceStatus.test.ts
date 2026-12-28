import { describe, expect, it } from 'vitest'
import { canAnswerQuestionnaire, combinedStatus, dayLabel, isPast } from './evidenceStatus'

describe('demandes de documents', () => {
  it('montre la demande qui demande le plus d’attention', () => {
    expect(combinedStatus(['uploaded', 'reissued'])).toBe('reissued')
    expect(combinedStatus(['uploaded', 'pending'])).toBe('pending')
    expect(combinedStatus(['uploaded', 'uploaded'])).toBe('uploaded')
    expect(combinedStatus([])).toBe('pending')
  })
  it('signale une date limite dépassée', () => {
    expect([isPast('2020-01-01'), isPast('2098-01-01'), isPast(null)]).toEqual([true, false, false])
    expect(dayLabel('2098-06-30')).toBe('30 juin 2098')
  })
  it('ferme les réponses à partir de la revue interne', () => {
    expect(['fieldwork', 'internal_review', 'client_review', 'closure'].map(canAnswerQuestionnaire)).toEqual([true, false, false, false])
  })
})
