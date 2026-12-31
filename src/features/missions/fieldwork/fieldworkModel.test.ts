import { describe, expect, it } from 'vitest'
import { filterItems, isSelectable, nextToEvaluate, workStatus, type WorkItem } from './fieldworkModel'

const item = (controlId: string, over: Partial<WorkItem> = {}): WorkItem =>
  // Cast : seuls les champs lus par le modèle sont fournis.
  ({ controlId, code: controlId, name: controlId, domainId: 'd', domain: 'D', assessment: { id: controlId, status: 'draft' }, auditor: null, mine: true, status: 'todo', risk: null, ...over }) as WorkItem
const risk = (value: string): WorkItem['risk'] => ({ level: { value } }) as WorkItem['risk']

describe('nextToEvaluate', () => {
  it('commence par le risque le plus élevé, puis suit la liste', () => {
    const items = [item('a'), item('b'), item('c', { risk: risk('medium') }), item('d', { risk: risk('critical') })]
    expect(nextToEvaluate(items, 'a')?.controlId).toBe('d')
    expect(nextToEvaluate([items[0], items[1]], 'a')?.controlId).toBe('b')
  })
  it('revient au début de la liste et saute ce qui ne se saisit pas', () => {
    const items = [item('a'), item('b', { status: 'waiting' }), item('c', { mine: false }), item('d', { status: 'submitted' })]
    expect(nextToEvaluate(items, 'd')?.controlId).toBe('a')
    expect(nextToEvaluate(items, 'a')).toBeNull()
  })
})

describe('état et lot', () => {
  it('une soumission l’emporte sur une attente', () => {
    expect(workStatus('submitted', true)).toBe('submitted')
    expect(workStatus('rejected', true)).toBe('waiting')
    expect(workStatus('rejected', false)).toBe('returned')
  })
  it('un contrôle prioritaire ne se soumet pas en lot', () => {
    expect(isSelectable(item('a'))).toBe(true)
    expect(isSelectable(item('a', { risk: risk('high') }))).toBe(false)
    expect(isSelectable(item('a', { mine: false }))).toBe(false)
  })
  it('« À faire » ne garde que mes contrôles à saisir', () => {
    expect(filterItems([item('a'), item('b', { mine: false }), item('c', { status: 'returned' })], 'todo', '').map((i) => i.controlId)).toEqual(['a', 'c'])
  })
})
