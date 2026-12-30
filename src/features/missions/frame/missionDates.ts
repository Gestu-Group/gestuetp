import type { Mission } from '../../../types/database.types'

const DAY = 86_400_000

/** Jour civil, sans décalage de fuseau. */
function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d) / DAY
}

function today(now: Date): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY
}

/** Jours avant la fin prévue ; négatif en cas de retard. */
export function daysLeft(endDate: string | null, now = new Date()): number | null {
  return endDate ? dayNumber(endDate) - today(now) : null
}

export function longDate(iso: string, withYear = true): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  const month = new Date(y, m - 1, d).toLocaleDateString('fr-FR', { month: 'long' })
  return `${d === 1 ? '1er' : d} ${month}${withYear ? ` ${y}` : ''}`
}

export function periodLabel(start: string | null, end: string | null): string | null {
  if (start && end) return `Du ${longDate(start, start.slice(0, 4) !== end.slice(0, 4))} au ${longDate(end)}`
  if (start) return `Depuis le ${longDate(start)}`
  return end ? `Jusqu’au ${longDate(end)}` : null
}

export interface Deadline { text: string; tone: 'late' | 'soon' | 'calm' }

export function deadlineOf(mission: Pick<Mission, 'status' | 'end_date'>, now = new Date()): Deadline | null {
  if (mission.status === 'closure') return { text: 'Clôturée', tone: 'calm' }
  const left = daysLeft(mission.end_date, now)
  if (left === null) return null
  if (left < 0) return { text: `En retard de ${-left} jour${left < -1 ? 's' : ''}`, tone: 'late' }
  if (left === 0) return { text: 'Échéance aujourd’hui', tone: 'soon' }
  return { text: `${left} jour${left > 1 ? 's' : ''} restant${left > 1 ? 's' : ''}`, tone: left <= 7 ? 'soon' : 'calm' }
}
