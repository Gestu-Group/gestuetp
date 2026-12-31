import { describe, expect, it } from 'vitest'
import { conformityScore } from '../../../../lib/conformity'
import { domainScores, hasGap, inView, isUpdated, isWaiting, scoreBand, type ClientObservation, type ClientFinding, type ClientResult } from './clientResults'

const finding = (classification: ClientFinding['classification']): ClientFinding =>
  ({ id: 'f', classification, description: 'd', risk: null, recommendation: null, priority: null, proposed_deadline: null })
const observation = (over: Partial<ClientObservation> = {}): ClientObservation => ({
  id: 'o', kind: 'reconsider', reason: 'r', contested_at: '2026-12-01', file_name: null, author: 'A', mine: true, previous_level: 'pc', previous_findings: [],
  decision: null, response: null, response_at: null, responder: null, ...over,
})
const result = (over: Partial<ClientResult> = {}): ClientResult => ({
  id: 'a', controlId: 'k', code: 'A.1', name: 'n', requirement: null, domainId: 'd', domainName: 'D', correcting: false, level: 'c', findings: [], observations: [], ...over,
})

describe('résultats lus par le client', () => {
  it('distingue les écarts', () => {
    expect(hasGap(result({ findings: [finding('observation')] }))).toBe(false)
    expect(hasGap(result({ level: 'na' }))).toBe(false)
    expect(hasGap(result({ level: 'lc' }))).toBe(true)
    expect(hasGap(result({ findings: [finding('minor_nc')] }))).toBe(true)
  })
  it('suit une observation jusqu’au nouveau résultat', () => {
    expect(isWaiting(result({ observations: [observation()] }))).toBe(true)
    const kept = result({ observations: [observation({ decision: 'changed' }), observation({ decision: 'kept' })] })
    expect([isWaiting(kept), isUpdated(kept)]).toEqual([false, false])
    const changed = result({ observations: [observation({ decision: 'changed' })] })
    expect(isUpdated(changed)).toBe(true)
    expect(isUpdated({ ...changed, correcting: true })).toBe(false)
    expect([result(), changed].filter((r) => inView(r, 'observations'))).toHaveLength(1)
  })
  it('calcule le score par domaine comme l\'équipe d\'audit', () => {
    expect(domainScores([result(), result({ level: 'nc' }), result({ level: 'na' }), result({ domainId: 'e', level: null })]))
      .toEqual([{ id: 'd', name: 'D', count: 3, score: 50 }, { id: 'e', name: 'D', count: 1, score: null }])
  })
  it('pondère comme le rapport', () => {
    expect(conformityScore(['c', 'lc', 'pc', 'nc', 'na', null])).toBe(56)
    expect(conformityScore(['na', null])).toBeNull()
  })
  it('applique les seuils 80, 60 et 40', () => {
    expect([80, 79, 60, 59, 40, 39].map((s) => scoreBand(s).label))
      .toEqual(['Maîtrisé', 'Satisfaisant', 'Satisfaisant', 'À renforcer', 'À renforcer', 'Insuffisant'])
  })
})
