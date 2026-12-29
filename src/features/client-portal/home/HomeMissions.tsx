import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import type { ClientMission } from '../useClientMissions'
import { ClientMissionCard } from '../missions/ClientMissionCard'
import { HomeSection } from './HomeSection'
import type { ClientTask } from './clientTasks'

const SHOWN = 6

interface HomeMissionsProps {
  /** Toutes les missions du contact. */
  missions: ClientMission[]
  tasks: ClientTask[]
  later: ClientTask[]
  /** Toutes les lectures ont réussi. */
  complete: boolean
}

/** Missions en cours et missions clôturées où il reste une action ; à défaut, les dernières missions. */
export function HomeMissions({ missions, tasks, later, complete }: HomeMissionsProps): JSX.Element {
  const waits = (id: string): boolean => tasks.some((t) => t.missionId === id)
  const active = missions.filter((m) => m.status !== 'closure' || waits(m.id) || later.some((t) => t.missionId === m.id))
  const current = (active.length > 0 ? active : missions).slice().sort((a, b) => Number(waits(b.id)) - Number(waits(a.id)))
  const all = (
    <Link to="/client/missions" className="inline-flex min-h-10 items-center gap-1 text-[13px] font-semibold text-forest-700 underline hover:text-forest-900">
      Toutes les missions<ChevronRight size={15} aria-hidden="true" />
    </Link>
  )
  return (
    <HomeSection id="missions" title={missions.length > 1 ? 'Vos missions' : 'Votre mission'} aside={missions.length > 1 ? all : undefined}>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {current.slice(0, SHOWN).map((m) => <li key={m.id} className="min-w-0"><ClientMissionCard mission={m} waiting={waits(m.id)} complete={complete} /></li>)}
      </ul>
    </HomeSection>
  )
}
