import { describe, expect, it } from 'vitest'
import { conformityScore } from '../../../../lib/conformity'
import { countResults, domainScores, inView, isReturned, needsExam, scoreBand, type ClientFinding, type ClientResult } from './clientResults'

const finding = (classification: ClientFinding['classification']): ClientFinding =>
  ({ id: 'f', classification, description: 'd', risk: null, recommendation: null, priority: null, proposed_deadline: null })
const contest = { id: 'c', reason: 'r', contested_at: '2026-12-01', previous_level: 'pc', response: null, response_at: null }
const result = (over: Partial<ClientResult> = {}): ClientResult => ({
  id: 'a', controlId: 'k', code: 'A.1', name: 'n', requirement: null, domainId: 'd', domainName: 'D',
  state: 'to_validate', level: 'c', findings: [], contests: [], reserve: null, ...over,
})

describe('résultats à valider par le client', () => {
  it('ne regroupe que les résultats sans écart et jamais contestés', () => {
    expect(needsExam(result({ findings: [finding('observation')] }))).toBe(false)
    expect(needsExam(result({ level: 'na' }))).toBe(false)
    expect(needsExam(result({ level: 'lc' }))).toBe(true)
    expect(needsExam(result({ level: null }))).toBe(true)
    expect(needsExam(result({ findings: [finding('minor_nc')] }))).toBe(true)
    expect(needsExam(result({ contests: [contest] }))).toBe(true)
  })
  it('garde un résultat contesté visible jusqu\'à son renvoi', () => {
    const results = [result(), result({ state: 'examining', contests: [contest] }), result({ state: 'reviewing', contests: [contest] }), result({ state: 'validated' })]
    expect(countResults(results)).toEqual({ total: 4, toValidate: 1, contested: 2, validated: 1 })
    expect(results.filter((r) => inView(r, 'contestes'))).toHaveLength(2)
    expect(isReturned(results[1])).toBe(false)
    expect(isReturned(result({ contests: [contest] }))).toBe(true)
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
