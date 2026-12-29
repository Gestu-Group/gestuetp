import type { ClientInterview } from '../interviews'

const compact = (day: string): string => day.slice(0, 10).replaceAll('-', '')
const escape = (text: string): string => text.replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n')

/** Le format limite une ligne à 75 octets : la suite commence par une espace. */
function fold(line: string): string {
  const parts: string[] = []
  let current = ''
  let size = 0
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length
    if (size + bytes > 74) { parts.push(current); current = ''; size = 0 }
    current += char
    size += bytes
  }
  return [...parts, current].join('\r\n ')
}

/** Jour et heure de fin, y compris après minuit. */
function endStamp(i: ClientInterview, time: string): string {
  const [y, m, d] = i.scheduled_date.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const end = new Date(Date.UTC(y, m - 1, d, h, min + (i.duration_minutes ?? 60)))
  return end.toISOString().slice(0, 19).replace(/[-:]/g, '')
}

/** Fichier d'agenda. Heures sans fuseau : l'agenda affiche l'heure annoncée par l'équipe. */
export function interviewCalendar(i: ClientInterview, now = new Date()): string {
  const time = i.scheduled_time?.slice(0, 5)
  const day = compact(i.scheduled_date)
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gestu//Portail client//FR', 'BEGIN:VEVENT',
    `UID:entretien-${i.id}`,
    `DTSTAMP:${now.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`,
    ...(time ? [`DTSTART:${day}T${time.replace(':', '')}00`, `DTEND:${endStamp(i, time)}`] : [`DTSTART;VALUE=DATE:${day}`]),
    `SUMMARY:${escape(i.title)}`,
    ...(i.location ? [`LOCATION:${escape(i.location)}`] : []),
    ...(i.topics.length > 0 ? [`DESCRIPTION:${escape(`Sujets : ${i.topics.join(', ')}`)}`] : []),
    'END:VEVENT', 'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

export function downloadInterview(i: ClientInterview): void {
  const url = URL.createObjectURL(new Blob([interviewCalendar(i)], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `entretien-${i.scheduled_date}.ics`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
