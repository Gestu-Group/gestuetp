import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../lib/supabase', () => ({ supabase: {} }))
import { durationLabel, interviewWhen, upcomingInterviews, type ClientInterview } from './interviews'

const base: ClientInterview = {
  id: 'i', title: 'Sauvegardes', scheduled_date: '2098-06-30', scheduled_time: '10:30:00', duration_minutes: 90,
  location: null, status: 'scheduled', auditor_name: null, topics: [], reschedule_requested_at: null,
}

describe('entretiens du portail', () => {
  it('écrit la durée', () => {
    expect([30, 60, 90, 125].map(durationLabel)).toEqual(['30 min', '1 h', '1 h 30', '2 h 05'])
  })
  it('écrit le jour prévu, sans décalage de fuseau', () => {
    expect(interviewWhen(base)).toBe('lundi 30 juin 2098 à 10:30, 1 h 30')
    expect(interviewWhen({ ...base, scheduled_time: null, duration_minutes: null })).toBe('lundi 30 juin 2098')
  })
  it('écarte les entretiens passés, annulés ou reportés', () => {
    const list = [base, { ...base, scheduled_date: '2020-01-01' }, { ...base, status: 'cancelled' as const }, { ...base, status: 'rescheduled' as const }]
    expect(upcomingInterviews(list)).toEqual([base])
  })
})
