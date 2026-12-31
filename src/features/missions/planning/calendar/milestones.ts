import { getMissionPhases } from '../../mission-constants'
import type { MissionCalendarEntry } from '../../../../types/database.types'
import { shortDay, type Dates } from './weeks'

export type MilestoneSlot = 'fieldwork' | 'internal_review' | 'client_review'
export interface Milestone { slot: MilestoneSlot; label: string; dates: Dates | null }

const SLOTS: MilestoneSlot[] = ['fieldwork', 'internal_review', 'client_review']

/** Grandes étapes du parcours de cette mission, avec leurs dates si elles sont fixées. */
export function milestonesOf(mission: Parameters<typeof getMissionPhases>[0], calendar: Pick<MissionCalendarEntry, 'slot' | 'start_date' | 'end_date'>[]): Milestone[] {
  const phases = getMissionPhases(mission)
  return SLOTS.flatMap((slot) => {
    const phase = phases.find((p) => p.key === slot)
    return phase ? [{ slot, label: phase.label, dates: calendar.find((e) => e.slot === slot) ?? null }] : []
  })
}

export const datesLabel = (d: Dates): string => {
  const years = d.start_date.slice(0, 4) !== d.end_date.slice(0, 4)
  return d.start_date === d.end_date ? `Le ${shortDay(d.start_date, true)}` : `Du ${shortDay(d.start_date, years)} au ${shortDay(d.end_date, true)}`
}
