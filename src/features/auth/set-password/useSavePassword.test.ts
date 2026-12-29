import { describe, expect, it, vi } from 'vitest'
import { failedSave } from './useSavePassword'

vi.mock('../../../lib/supabase', () => ({ supabase: {} }))

describe('failedSave', () => {
  it('critère non respecté : le lien reste utilisable', () => {
    expect(failedSave({ status: 422, rules: ['Au moins un chiffre'] })).toEqual({ result: 'refused', rules: ['Au moins un chiffre'] })
  })
  it('lien refusé', () => { expect(failedSave({ status: 400 })).toEqual({ result: 'dead' }) })
  it.each([undefined, 429, 500, 503])('panne ou limite (%s) : à réessayer', (status) => {
    expect(failedSave({ status })).toEqual({ result: 'unavailable' })
  })
})
