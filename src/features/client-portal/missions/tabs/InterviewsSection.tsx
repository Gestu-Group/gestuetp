import { Calendar } from 'lucide-react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { interviewWhen, type ClientInterview } from '../interviews'
import { useClientInterviews } from './useClientInterviews'

const STATUS: Record<ClientInterview['status'], { label: string; badge: string; card: string }> = {
  scheduled: { label: 'Prévu', badge: 'text-forest-700 bg-forest-100', card: 'border-forest-300 bg-forest-50' },
  rescheduled: { label: 'Reporté, nouvelle date à venir', badge: 'text-amber-800 bg-amber-100', card: 'border-amber-200 bg-amber-50' },
  cancelled: { label: 'Annulé', badge: 'text-red-700 bg-red-50', card: 'border-gray-200 bg-white' },
  completed: { label: 'Terminé', badge: 'text-gray-600 bg-gray-100', card: 'border-gray-200 bg-white' },
}

/** Section « Entretiens » du portail client. */
export function InterviewsSection({ missionId }: { missionId: string }): JSX.Element {
  const { interviews, loading, error } = useClientInterviews(missionId)

  return (
    <section>
      <div className="flex items-center gap-2 mb-3">
        <Calendar size={15} className="text-forest-700" aria-hidden="true" />
        <h3 className="text-sm font-bold">Entretiens</h3>
      </div>
      {loading && <p role="status" className="text-xs text-gray-600 text-center py-4">Chargement des entretiens</p>}
      {error && <ErrorAlert message="Vos entretiens ne se chargent pas. Rechargez la page." />}
      {!loading && !error && interviews.length === 0 && (
        <p className="bg-white border border-gray-200 rounded-xl p-5 text-center text-xs text-gray-600">Les entretiens prévus apparaîtront ici.</p>
      )}
      <ul className="space-y-2">
        {interviews.map((iv) => {
          const status = STATUS[iv.status]
          const off = iv.status === 'cancelled' || iv.status === 'rescheduled'
          return (
            <li key={iv.id} className={`border rounded-lg px-4 py-3 ${status.card}`}>
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <p className="text-[13px] font-semibold text-gray-900 min-w-0 break-words">{iv.title}</p>
                <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${status.badge}`}>{status.label}</span>
              </div>
              <p className={`text-[12px] text-gray-700 mt-1 ${off ? 'line-through' : ''}`}>{interviewWhen(iv)}</p>
              {iv.location && <p className="text-[12px] text-gray-600 mt-0.5 break-words">Lieu : {iv.location}</p>}
              {iv.auditor_name && <p className="text-[12px] text-gray-600 mt-0.5">Avec {iv.auditor_name}</p>}
              {iv.topics.length > 0 && <p className="text-[12px] text-gray-600 mt-0.5">Sujets : {iv.topics.join(', ')}</p>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
