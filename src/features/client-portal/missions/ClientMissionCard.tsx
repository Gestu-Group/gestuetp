import { Link } from 'react-router-dom'
import { useVocab } from '../../edition/useVocab'
import { hasClientReviewPhase } from '../../missions/mission-constants'
import { missionSteps } from '../home/missionSteps'
import type { ClientMission } from '../useClientMissions'

interface ClientMissionCardProps {
  mission: ClientMission
  /** Le client a quelque chose à faire sur cette mission. */
  waiting: boolean
  /** Toutes ses actions ont pu être lues : sinon, on ne dit pas que c'est au tour de l'équipe. */
  complete: boolean
}

export function ClientMissionCard({ mission, waiting, complete }: ClientMissionCardProps): JSX.Element {
  const { providerTerm } = useVocab()
  const { labels, current } = missionSteps(mission)
  const turn = waiting ? 'Action attendue'
    : mission.status === 'closure' ? 'Clôturée'
      : mission.permission === 'viewer' ? 'Consultation seulement'
        : mission.status === 'client_review' && hasClientReviewPhase(mission) ? 'Validation en cours'
          : complete ? `Votre ${providerTerm} travaille` : null

  return (
    <Link to={`/client/missions/${mission.id}`} className="flex h-full flex-col gap-3 rounded-xl border border-gray-200 bg-white px-5 py-4 transition-colors hover:border-forest-500 hover:shadow-sm">
      <span className="min-w-0">
        <span className="block break-words text-[14px] font-semibold text-gray-900">{mission.name}</span>
        <span className="mt-0.5 block break-words text-[13px] text-gray-600">{[mission.cabinet_name, mission.framework_name].filter(Boolean).join(', ')}</span>
      </span>
      <span className="mt-auto block">
        <span aria-hidden="true" className="flex gap-[3px]">
          {labels.map((label, i) => <span key={label} className={`h-1.5 flex-1 rounded-full ${i < current ? 'bg-forest-500' : i === current ? 'bg-gold-500' : 'bg-gray-200'}`} />)}
        </span>
        <span className="mt-1.5 block text-[13px] text-gray-700">Étape {current + 1} sur {labels.length} : <span className="font-semibold">{labels[current]}</span></span>
      </span>
      {turn && <span className={`self-start rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${waiting ? 'bg-gold-200 text-[#6B500F]' : 'bg-gray-100 text-gray-700'}`}>{turn}</span>}
    </Link>
  )
}
