import type { InterviewStatus } from '../../../../types/database.types'

/** Avis envoyé au client par notify-interview. */
export type ClientNotice = 'scheduled' | 'updated' | 'postponed' | 'cancelled'

export const STATUS_NOTICE: Partial<Record<InterviewStatus, ClientNotice>> = { cancelled: 'cancelled', rescheduled: 'postponed' }

interface Shown { status: InterviewStatus; scheduled_date: string; scheduled_time: string | null; duration_minutes: number | null; location: string | null }

type When = Omit<Shown, 'status'>
const time = (w: When): string => (w.scheduled_time ?? '').slice(0, 5)

/** Une nouvelle date ou heure suffit à remettre un entretien reporté au calendrier. */
export const isNewSlot = (before: When, after: When): boolean =>
  before.scheduled_date !== after.scheduled_date || time(before) !== time(after)

/**
 * Le client est prévenu si l'horaire, la durée ou le lieu change, pas pour un titre ou des notes.
 * Un entretien reporté reste silencieux tant que sa date n'est pas confirmée (`confirmed`).
 */
export function editNotice(before: Shown, after: When, confirmed = false): ClientNotice | null {
  if (before.status === 'cancelled' || before.status === 'completed') return null
  if (before.status === 'rescheduled') return confirmed || isNewSlot(before, after) ? 'updated' : null
  const same = !isNewSlot(before, after)
    && before.duration_minutes === after.duration_minutes && (before.location ?? '') === (after.location ?? '')
  return same ? null : 'updated'
}
