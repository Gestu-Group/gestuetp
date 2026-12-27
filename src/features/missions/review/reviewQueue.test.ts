import { describe, it, expect } from 'vitest'
import { isActionable, isWithClient } from './reviewQueue'

const mission = (status: string): { status: string; lead_auditor_user: { id: string } } => ({ status, lead_auditor_user: { id: 'chef' } })

describe('isActionable', () => {
  it('pendant les travaux, l’associé valide ce que le chef a relu', () => {
    expect(isActionable({ status: 'in_review', auditor_id: 'x' }, 'associate_review', mission('fieldwork'))).toBe(true)
    expect(isActionable({ status: 'submitted', auditor_id: 'x' }, 'lead_review', mission('fieldwork'))).toBe(true)
  })

  it('un contrôle chez le client n’attend plus l’équipe', () => {
    expect(isWithClient('in_review', 'client_review')).toBe(true)
    expect(isActionable({ status: 'in_review', auditor_id: 'x' }, 'associate_review', mission('client_review'))).toBe(false)
  })

  it('un contrôle corrigé par le chef est relu par l’associé avant de repartir', () => {
    expect(isActionable({ status: 'submitted', auditor_id: 'chef' }, 'associate_review', mission('client_review'))).toBe(true)
    expect(isActionable({ status: 'submitted', auditor_id: 'x' }, 'associate_review', mission('client_review'))).toBe(false)
  })

  it('plus aucune décision après la clôture', () => {
    expect(isActionable({ status: 'submitted', auditor_id: 'x' }, 'lead_review', mission('closure'))).toBe(false)
  })
})
