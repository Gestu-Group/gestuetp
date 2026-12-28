import { describe, expect, it } from 'vitest'
import { clientResponseTab, parseMissionTab } from './missionTab'

describe('parseMissionTab', () => {
  it('ignore un onglet inconnu', () => {
    expect(parseMissionTab('fieldwork')).toBe('fieldwork')
    expect(parseMissionTab('autre')).toBe('overview')
    expect(parseMissionTab(null)).toBe('overview')
  })
})

describe('clientResponseTab', () => {
  it('mène au contrôle la personne qui doit le corriger', () => {
    expect(clientResponseTab({ auditor_id: 'u', status: 'draft' }, 'u', true)).toBe('fieldwork')
    expect(clientResponseTab({ auditor_id: 'u', status: 'draft' }, 'u', false)).toBe('fieldwork')
  })
  it('mène au suivi le chef et l’associé dans les autres cas', () => {
    expect(clientResponseTab({ auditor_id: 'v', status: 'draft' }, 'u', true)).toBe('client_review')
    expect(clientResponseTab({ auditor_id: 'u', status: 'approved' }, 'u', true)).toBe('client_review')
    expect(clientResponseTab(undefined, 'u', true)).toBe('client_review')
  })
})
