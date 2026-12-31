import { describe, expect, it } from 'vitest'
import type { FindingTemplate } from '../../../../types/database.types'
import { answerKind, findingGaps, levelAfter, proposalsFor } from './answer'

const f = (classification: 'major_nc' | 'minor_nc' | 'observation' | 'strength'): { classification: typeof classification } => ({ classification })

describe('réponse et conclusion', () => {
  it('un constat l’emporte sur le niveau enregistré', () => {
    expect(answerKind('c', 1)).toBe('findings')
    expect(answerKind('c', 0)).toBe('nothing')
    expect(answerKind(null, 0)).toBe('none')
  })
  it('la conclusion suit les constats, sauf si l’auditeur en a choisi une autre', () => {
    const deduced = levelAfter(null, [], [f('minor_nc')])
    expect(deduced).not.toBeNull()
    expect(levelAfter(deduced, [f('minor_nc')], [f('minor_nc'), f('major_nc')])).toBe(levelAfter(null, [], [f('minor_nc'), f('major_nc')]))
    expect(levelAfter('na', [f('minor_nc')], [f('major_nc')])).toBe('na')
    expect(levelAfter('nc', [f('major_nc')], [])).toBeNull()
  })
  it('les propositions viennent du constat choisi, sans doublon', () => {
    // Cast : seuls les champs lus par la fonction sont fournis.
    const t = [{ id: '1', description: 'A', classification: 'minor_nc', risks: ['r1', 'r1 '], recommendations: ['x'] }, { id: '2', description: 'B', classification: 'minor_nc', risks: ['r2'], recommendations: [] }] as unknown as FindingTemplate[]
    expect(proposalsFor(t, null, { description: 'A', classification: 'minor_nc' }).risks).toEqual(['r1'])
    expect(proposalsFor(t, null, { description: 'Autre', classification: 'minor_nc' }).risks).toEqual(['r1', 'r2'])
    expect(proposalsFor(t, null, { description: '', classification: 'minor_nc' }).risks).toEqual([])
  })
  it('un écart demande une recommandation, pas un point fort', () => {
    expect(findingGaps({ classification: 'minor_nc', description: 'x', recommendation: ' ', priority: 'low' })).toEqual(['la recommandation'])
    expect(findingGaps({ classification: 'strength', description: 'x', recommendation: null, priority: null })).toEqual([])
  })
})
