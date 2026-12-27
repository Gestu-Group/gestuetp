import { describe, expect, it } from 'vitest'
import { checkPhone } from './checkPhone'

describe('checkPhone', () => {
  it('accepte un champ vide ou un numéro complet', () => {
    for (const v of ['', '  ', '+221 77 000 00 00', '33 800 00 00', '(221) 77-000-00-00']) expect(checkPhone(v)).toBeNull()
  })
  it('signale un numéro incomplet', () => expect(checkPhone('+221 77 0')).toContain('Il manque des chiffres'))
  it('signale des lettres', () => expect(checkPhone('77 000 00 0O')).toContain('seulement des chiffres'))
})
