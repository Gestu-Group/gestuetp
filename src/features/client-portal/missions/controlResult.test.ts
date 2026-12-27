import { describe, expect, it } from 'vitest'
import { conformityScore } from '../../../lib/conformity'
import { controlResult, isConforme, levelLabel, resultStats } from './controlResult'

type Control = Parameters<typeof resultStats>[0][number]
const control = (conformityLevel: string | null, classification: Control['classification'] = null): Control =>
  ({ assessmentId: 'a', conformityLevel, classification })

describe('résultats présentés au client', () => {
  it('donne 100 % à une mission conforme par la voie rapide', () => {
    const stats = resultStats([control('c', 'observation'), control('c', 'observation')])
    expect(stats).toMatchObject({ score: 100, conformes: 2, observations: 0 })
  })
  it('ne présente jamais un contrôle non conforme sans constat comme conforme', () => {
    expect(controlResult(control('nc'))).toBe('major_nc')
    expect(controlResult(control('pc'))).toBe('minor_nc')
    expect(levelLabel(control('nc'))).toBe('Non conforme')
    expect(resultStats([control('nc')])).toMatchObject({ score: 0, conformes: 0, majorNc: 1 })
  })
  it("exclut le non applicable et le non noté du score", () => {
    expect(resultStats([control('c'), control('na'), control(null)]).score).toBe(100)
    expect(resultStats([control('na')]).score).toBeNull()
    expect(controlResult(control('na'))).toBe('not_applicable')
  })
  it('ignore les contrôles sans évaluation', () => {
    expect(resultStats([control('pc'), { ...control(null), assessmentId: null }])).toMatchObject({ total: 2, score: 50 })
  })
  it('garde un écart constaté, et compte un point fort conforme dans les deux', () => {
    expect(controlResult(control('c', 'minor_nc'))).toBe('minor_nc')
    expect(isConforme(control('c', 'strength'))).toBe(true)
  })
  it('pondère comme le rapport', () => {
    expect(conformityScore(['c', 'lc', 'pc', 'nc', 'na', null])).toBe(56)
  })
})
