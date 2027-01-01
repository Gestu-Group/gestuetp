import type { DomainWithControls } from '../../../frameworks/useFrameworkDetail'
import type { MissionCalendarEntry } from '../../../../types/database.types'
import type { MissionDetail } from '../../useMissionDetail'
import { longDate } from '../../frame/missionDates'

const DAY = 86_400_000
const MAX_WEEKS = 104

const stamp = (iso: string): number => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) }
const iso = (t: number): string => new Date(t).toISOString().slice(0, 10)
export const addDays = (day: string, n: number): string => iso(stamp(day) + n * DAY)
/** Lundi de la semaine d'un jour. */
export const mondayOf = (day: string): string => addDays(day, -((new Date(stamp(day)).getUTCDay() + 6) % 7))
export const fridayOf = (monday: string): string => addDays(monday, 4)

/** Jour civil de la personne. */
export const localToday = (): string => { const d = new Date(); return iso(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) }

export type Dates = Pick<MissionCalendarEntry, 'start_date' | 'end_date'>

/** Lundis à proposer : ceux de la mission, élargis aux dates déjà choisies. Trois mois si la mission n'a pas de dates. */
export function weeksOf(mission: Pick<MissionDetail, 'start_date' | 'end_date'>, entries: Dates[], today: string): string[] {
  const start = mission.start_date?.slice(0, 10) ?? (mission.end_date && mission.end_date.slice(0, 10) < today ? mission.end_date.slice(0, 10) : today)
  const end = mission.end_date?.slice(0, 10) ?? addDays(start, 12 * 7)
  const first = mondayOf([start, ...entries.map((e) => e.start_date)].sort()[0])
  const last = mondayOf([start, end, ...entries.map((e) => e.end_date)].sort().slice(-1)[0])
  // Fin prévue dépassée : quatre semaines à venir restent proposées pour replanifier.
  const soon = end < today ? mondayOf(addDays(today, 28)) : last
  const count = Math.min(MAX_WEEKS, Math.round((stamp(soon > last ? soon : last) - stamp(first)) / (7 * DAY)) + 1)
  return Array.from({ length: count }, (_, i) => addDays(first, i * 7))
}

/** Nombre de semaines couvertes, de la première à la dernière. */
export const weekSpan = (d: Dates): number => Math.round((stamp(mondayOf(d.end_date)) - stamp(mondayOf(d.start_date))) / (7 * DAY)) + 1

export function shortDay(day: string, withYear = false): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) }).replace(/^1 /, '1er ')
}

export interface CalendarRow { key: string; slot: 'priority' | 'domain'; domainId: string | null; label: string; count: number; dates: Dates | null }

/** Une ligne pour les contrôles à examiner en premier, puis une par domaine pour les autres. */
export function calendarRows(domains: DomainWithControls[], priority: Set<string>, calendar: MissionCalendarEntry[]): CalendarRow[] {
  const find = (slot: string, domainId: string | null): Dates | null => calendar.find((e) => e.slot === slot && e.domain_id === domainId) ?? null
  const rows = domains.map((d): CalendarRow => ({
    key: d.id, slot: 'domain', domainId: d.id, label: d.name, count: d.controls.filter((c) => !priority.has(c.id)).length, dates: find('domain', d.id),
  })).filter((r) => r.count > 0)
  return priority.size > 0 ? [{ key: 'priority', slot: 'priority', domainId: null, label: 'À examiner en premier', count: priority.size, dates: find('priority', null) }, ...rows] : rows
}

/** Du premier au dernier jour de travail prévu. */
export function spanOf(list: (Dates | null)[]): Dates | null {
  const set = list.filter((d): d is Dates => d !== null)
  if (set.length === 0) return null
  return { start_date: set.map((d) => d.start_date).sort()[0], end_date: set.map((d) => d.end_date).sort().slice(-1)[0] }
}

/** Ce qui ne tient pas dans les dates prévues. Rien ne bloque : le chef de mission décide. */
export function calendarWarnings(rows: CalendarRow[], calendar: MissionCalendarEntry[], mission: Pick<MissionDetail, 'start_date' | 'end_date'>): string[] {
  const work = spanOf(rows.map((r) => r.dates))
  const step = (slot: string): Dates | null => calendar.find((e) => e.slot === slot) ?? null
  const fieldwork = step('fieldwork')
  const all = spanOf([work, fieldwork, step('internal_review'), step('client_review')])
  const list: string[] = []
  // Une semaine se termine le vendredi : une mission qui finit dans la semaine n'est pas dépassée.
  if (all && mission.end_date && mondayOf(all.end_date) > mondayOf(mission.end_date)) list.push(`Le calendrier va jusqu’au ${longDate(all.end_date)}, après la fin prévue de la mission, le ${longDate(mission.end_date)}.`)
  if (all && mission.start_date && mondayOf(all.start_date) < mondayOf(mission.start_date)) list.push(`Le calendrier commence le ${longDate(all.start_date)}, avant le début de la mission, le ${longDate(mission.start_date)}.`)
  if (work && fieldwork && mondayOf(work.end_date) > mondayOf(fieldwork.end_date)) list.push(`Un domaine se termine le ${longDate(work.end_date)}, après la fin prévue des travaux, le ${longDate(fieldwork.end_date)}.`)
  const order = [fieldwork ?? work, step('internal_review'), step('client_review')].filter((d): d is Dates => d !== null)
  if (order.some((d, i) => i > 0 && d.start_date < order[i - 1].start_date)) list.push('Une étape commence avant celle qui la précède.')
  return list
}
