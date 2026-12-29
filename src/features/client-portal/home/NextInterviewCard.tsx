import { Link } from 'react-router-dom'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { interviewWhen, type ClientInterview } from '../missions/interviews'
import { CARD, HomeSection } from './HomeSection'

interface NextInterviewCardProps {
  interview: ClientInterview | null
  missionId: string | null
  missionName?: string
  failed: boolean
}

function dayAndMonth(day: string): [string, string] {
  const [y, m, d] = day.split('-').map(Number)
  return [String(d), new Date(y, m - 1, d).toLocaleDateString('fr-FR', { month: 'short' })]
}

export function NextInterviewCard({ interview, missionId, missionName, failed }: NextInterviewCardProps): JSX.Element {
  const [day, month] = interview ? dayAndMonth(interview.scheduled_date) : ['', '']
  return (
    <HomeSection id="rendez-vous" title="Prochain rendez-vous">
      {failed ? <ErrorAlert message="Vos rendez-vous ne se chargent pas. Rechargez la page." /> : !interview ? (
        <p className={`p-4 text-[13px] text-gray-700 ${CARD}`}>Aucun entretien prévu.</p>
      ) : (
        <Link to={`/client/missions/${missionId}?onglet=echanges&rubrique=entretiens`} className={`flex gap-3.5 p-4 hover:border-forest-500 ${CARD}`}>
          <span aria-hidden="true" className="flex h-[52px] w-12 shrink-0 flex-col items-center justify-center rounded-[10px] bg-forest-50 text-forest-900">
            <span className="text-[18px] font-bold leading-tight">{day}</span><span className="text-[12px] font-semibold">{month}</span>
          </span>
          <span className="min-w-0 text-[13px]">
            <span className="block break-words font-semibold text-gray-900">{interview.title}</span>
            <span className="mt-0.5 block text-gray-700 first-letter:uppercase">{interviewWhen(interview)}</span>
            {interview.reschedule_requested_at && <span className="mt-0.5 block font-medium text-gray-900">Vous avez demandé un autre horaire</span>}
            {missionName && <span className="mt-0.5 block break-words text-gray-600">{missionName}</span>}
          </span>
        </Link>
      )}
    </HomeSection>
  )
}
