import { useState, useEffect } from 'react'
import { CalendarDays } from 'lucide-react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { fetchClientInterviews, upcomingInterviews } from '../interviews'

interface Deadline {
  id: string
  label: string
  date: string
  dateFormatted: string
  type: 'interview' | 'milestone'
  isNext: boolean
}

interface ClientUpcomingDeadlinesProps {
  missionId: string
  endDate: string | null
  status: string
}

export function ClientUpcomingDeadlines({ missionId, endDate, status }: ClientUpcomingDeadlinesProps): JSX.Element {
  const [deadlines, setDeadlines] = useState<Deadline[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    const fetchDeadlines = async (): Promise<void> => {
      setLoading(true)
      setFailed(false)
      const now = new Date()
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      const interviews = upcomingInterviews(await fetchClientInterviews(missionId, controller.signal))
      if (controller.signal.aborted) return

      const items: Deadline[] = interviews.slice(0, 4).map((iv) => ({
        id: iv.id, label: iv.title, date: iv.scheduled_date, dateFormatted: formatDate(iv.scheduled_date), type: 'interview', isNext: false,
      }))

      // Add end date milestone
      if (endDate && endDate >= today) {
        items.push({
          id: 'end-date',
          label: 'Fin de mission',
          date: endDate,
          dateFormatted: formatDate(endDate),
          type: 'milestone',
          isNext: false,
        })
      }

      // Sort by date
      items.sort((a, b) => a.date.localeCompare(b.date))

      // Mark first as "next"
      if (items.length > 0) items[0].isNext = true

      setDeadlines(items.slice(0, 5))
      setLoading(false)
    }

    fetchDeadlines().catch((err: unknown) => {
      // Abort au démontage : rejet attendu, on l'ignore
      if (controller.signal.aborted) return
      console.error('ClientUpcomingDeadlines:', err instanceof Error ? err.message : err)
      setFailed(true)
      setLoading(false)
    })
    return () => controller.abort()
  }, [missionId, endDate, status])

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      <div className="flex items-center gap-2 mb-4">
        <CalendarDays size={15} className="text-gray-400" />
        <span className="text-[13px] font-semibold text-gray-700">Prochaines {'\u00e9'}ch{'\u00e9'}ances</span>
      </div>
      {loading ? (
        <p className="text-xs text-gray-300 text-center py-4">Chargement...</p>
      ) : failed ? (
        <ErrorAlert message="Vos échéances ne se chargent pas. Rechargez la page." />
      ) : deadlines.length === 0 ? (
        <p className="text-xs text-gray-300 text-center py-4">Aucune {'\u00e9'}ch{'\u00e9'}ance {'\u00e0'} venir</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {deadlines.map((d) => (
            <div
              key={d.id}
              className={`flex items-center gap-3 p-2.5 rounded-lg ${
                d.isNext
                  ? 'bg-forest-50 border border-forest-100'
                  : 'bg-white border border-gray-100'
              }`}
            >
              <span className={`text-[11px] font-bold min-w-[50px] ${
                d.isNext ? 'text-forest-700' : 'text-gray-400'
              }`}>
                {d.dateFormatted}
              </span>
              <span className={`text-[12px] flex-1 ${
                d.isNext ? 'text-gray-900 font-medium' : 'text-gray-600'
              }`}>
                {d.label}
              </span>
              {d.type === 'interview' && (
                <span className="text-[9px] font-medium text-forest-700 bg-forest-100 px-1.5 py-0.5 rounded-full">Entretien</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}
