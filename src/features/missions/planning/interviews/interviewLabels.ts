import type { InterviewStatus } from '../../../../types/database.types'
import { longDate } from '../../frame/missionDates'
import type { PlannedInterview } from '../usePlanningData'

export const INTERVIEW_STATUS: Record<InterviewStatus, { label: string; tone: string }> = {
  scheduled: { label: 'Prévu', tone: 'bg-forest-50 text-forest-900' },
  completed: { label: 'Terminé', tone: 'bg-gray-100 text-gray-700' },
  cancelled: { label: 'Annulé', tone: 'bg-red-50 text-red-700' },
  rescheduled: { label: 'Reporté', tone: 'bg-gold-200 text-gray-900' },
}

const hour = (minutes: number): string => { const m = minutes % 60; return `${Math.floor(minutes / 60) % 24} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` }
const startOf = (time: string): number => { const [h, m] = time.split(':').map(Number); return h * 60 + m }

/** « 14 octobre, 10 h à 11 h » */
export const interviewSlot = (i: Pick<PlannedInterview, 'scheduled_date' | 'scheduled_time' | 'duration_minutes'>): string =>
  `${longDate(i.scheduled_date, i.scheduled_date.slice(0, 4) !== String(new Date().getFullYear()))}, ${hour(startOf(i.scheduled_time))} à ${hour(startOf(i.scheduled_time) + i.duration_minutes)}`

export const isPlanned = (i: Pick<PlannedInterview, 'status'>): boolean => i.status === 'scheduled' || i.status === 'rescheduled'
