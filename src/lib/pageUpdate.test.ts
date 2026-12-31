import { describe, expect, it } from 'vitest'
import { shouldReload } from './pageUpdate'

describe('rechargement après une mise en ligne', () => {
  it('recharge la première fois', () => expect(shouldReload(100_000, null, true)).toBe(true))
  it('ne tourne pas en boucle', () => expect(shouldReload(100_000, '95000', true)).toBe(false))
  it('recharge de nouveau à la mise en ligne suivante', () => expect(shouldReload(200_000, '95000', true)).toBe(true))
  it('ne recharge pas hors connexion', () => expect(shouldReload(100_000, null, false)).toBe(false))
})
