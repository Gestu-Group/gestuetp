import { describe, expect, it } from 'vitest'
import { loginFailure } from './loginErrors'

describe('loginFailure', () => {
  it('garde un seul message pour tout refus du serveur', () => {
    expect(loginFailure({ status: 400 })).toBe('credentials')
    expect(loginFailure({ status: 422 })).toBe('credentials')
  })
  it('signale un trop grand nombre de tentatives', () => {
    expect(loginFailure({ status: 429 })).toBe('too_many')
  })
  it('ne met pas le mot de passe en cause pendant une panne', () => {
    expect(loginFailure({})).toBe('unavailable')
    expect(loginFailure({ status: 0 })).toBe('unavailable')
    expect(loginFailure({ status: 503 })).toBe('unavailable')
  })
})
