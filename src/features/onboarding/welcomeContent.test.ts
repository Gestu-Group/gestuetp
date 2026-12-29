import { describe, expect, it } from 'vitest'
import { clientWelcome, staffWelcome } from './welcomeContent'

const todo = (...keys: string[]): { key: string; to: string }[] => keys.map((key) => ({ key, to: `/${key}` }))
const cabinet = { orgName: 'Cabinet Exemple', supervises: false, hasClients: true }

describe('staffWelcome', () => {
  it("guide l'administrateur d'un nouvel espace", () => {
    const c = staffWelcome({ ...cabinet, todo: todo('org', 'team', 'client', 'mission') })
    expect(c.steps.map((s) => s.title)).toEqual(['Présentez votre organisation', 'Invitez votre équipe', 'Ajoutez un client et lancez une mission'])
    expect(c.intro).toContain('Trois étapes suffisent')
    expect(c.cta).toEqual({ label: 'Compléter mon organisation', to: '/org' })
  })
  it('ne demande rien à qui ne peut pas présenter l\'organisation, ou quand c\'est fait', () => {
    expect(staffWelcome({ ...cabinet, todo: [] }).cta.to).toBeUndefined()
    expect(staffWelcome({ ...cabinet, todo: todo('mission') }).heading).toBe('Ce que vous pouvez faire')
  })
  it('parle le vocabulaire du régulateur et de la conformité interne', () => {
    const all = todo('org', 'client', 'mission')
    expect(staffWelcome({ ...cabinet, supervises: true, todo: all }).steps[1].title).toBe('Ajoutez un assujetti et lancez un contrôle')
    expect(staffWelcome({ ...cabinet, hasClients: false, todo: all }).steps[1].title).toBe('Lancez une campagne')
  })
})

describe('clientWelcome', () => {
  it('nomme qui conduit la mission', () => {
    expect(clientWelcome({ providers: ['Cabinet Exemple'], asksDecision: true }).intro).toBe("Cabinet Exemple vous ouvre l'accès à votre mission.")
    expect(clientWelcome({ providers: ['A', 'B'], asksDecision: true }).intro).toBe('Vous avez maintenant accès à vos missions.')
  })
  it('ne promet pas de validation chez un régulateur, ni d\'audit sans mission', () => {
    expect(clientWelcome({ providers: ['A'], asksDecision: false }).steps[2].title).toBe('Vous consultez les résultats')
    expect(clientWelcome({ providers: [], asksDecision: true }).heading).toBe('Comment ça se passe')
  })
})
