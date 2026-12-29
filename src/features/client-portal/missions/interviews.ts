import { supabase } from '../../../lib/supabase'

export interface ClientInterview {
  id: string
  title: string
  scheduled_date: string
  scheduled_time: string | null
  duration_minutes: number | null
  location: string | null
  status: 'scheduled' | 'completed' | 'cancelled' | 'rescheduled'
  auditor_name: string | null
  topics: string[]
  /** Demande d'un autre horaire en attente de réponse. */
  reschedule_requested_at: string | null
}

/** Lecture unique des entretiens du portail : la base ne rend que ce qui concerne le client. */
export async function fetchClientInterviews(missionId: string, signal: AbortSignal): Promise<ClientInterview[]> {
  const { data, error } = await supabase.rpc('client_mission_interviews', { p_mission: missionId }).abortSignal(signal)
  if (error) throw new Error(`client_mission_interviews: ${error.message}`)
  return data ?? []
}

const today = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Encore devant nous : prévu, ou reporté dont la nouvelle date est attendue. */
export const isAhead = (i: ClientInterview): boolean =>
  i.status === 'rescheduled' || (i.status === 'scheduled' && i.scheduled_date >= today())

/** Entretiens à venir auxquels le client est attendu. */
export const upcomingInterviews = (list: ClientInterview[]): ClientInterview[] =>
  list.filter((i) => i.status === 'scheduled' && i.scheduled_date >= today())

/** « mardi 30 juin 2026 à 10:30, 1 h 30 » */
export function interviewWhen(i: Pick<ClientInterview, 'scheduled_date' | 'scheduled_time' | 'duration_minutes'>): string {
  const [y, m, d] = i.scheduled_date.split('-').map(Number)
  const day = new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const time = i.scheduled_time ? ` à ${i.scheduled_time.slice(0, 5)}` : ''
  return `${day}${time}${i.duration_minutes ? `, ${durationLabel(i.duration_minutes)}` : ''}`
}

export function durationLabel(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (h === 0) return `${rest} min`
  return rest ? `${h} h ${String(rest).padStart(2, '0')}` : `${h} h`
}
