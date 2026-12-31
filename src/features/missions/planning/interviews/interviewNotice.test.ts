import { describe, expect, it } from 'vitest'
import { editNotice } from './interviewNotice'

const before = { status: 'scheduled' as const, scheduled_date: '2098-06-30', scheduled_time: '10:30:00', duration_minutes: 60, location: null }
const after = { scheduled_date: '2098-06-30', scheduled_time: '10:30', duration_minutes: 60, location: '' }

describe('avis au client après une modification', () => {
  it('ne dit rien si le client ne voit aucun changement', () => expect(editNotice(before, after)).toBeNull())
  it('annonce un nouvel horaire ou lieu', () => {
    expect(editNotice(before, { ...after, scheduled_time: '11:00' })).toBe('updated')
    expect(editNotice(before, { ...after, location: 'Salle B' })).toBe('updated')
  })
  it('garde un entretien reporté tant que sa date n’est pas confirmée', () => {
    const postponed = { ...before, status: 'rescheduled' as const }
    expect(editNotice(postponed, { ...after, location: 'Salle B' })).toBeNull()
    expect(editNotice(postponed, after, true)).toBe('updated')
    expect(editNotice(postponed, { ...after, scheduled_date: '2098-07-02' })).toBe('updated')
  })
  it('ne dit rien pour un entretien annulé', () => expect(editNotice({ ...before, status: 'cancelled' }, { ...after, location: 'Salle B' })).toBeNull())
})
