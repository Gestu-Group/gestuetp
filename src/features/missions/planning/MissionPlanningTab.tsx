import { useMemo, useState } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useAuth } from '../../../hooks/useAuth'
import { useToast } from '../../../hooks/useToast'
import { plural } from '../../../lib/plural'
import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'
import { scopeDomains } from '../frame/missionCounts'
import { isStepEnabled } from '../mission-constants'
import type { MissionTab } from '../missionTab'
import { NextActionCard } from '../overview/NextActionCard'
import { controlIndex } from '../scoping/controls/controlIndex'
import { useNoteAudience } from '../scoping/useNoteAudience'
import { useAssignControls } from '../useAssignControls'
import type { ControlAssignmentRow, MissionDetail, MissionMemberRow } from '../useMissionDetail'
import { CalendarPart } from './calendar/CalendarPart'
import { localToday } from './calendar/weeks'
import { isPlanned } from './interviews/interviewLabels'
import { InterviewsPart } from './interviews/InterviewsPart'
import { PlanningTabs, type PlanningTabItem, type PlanningTabKey } from './PlanningTabs'
import { interviewsSummary, planningAction, remainingPoints, teamFacts, teamSummary } from './planningSummary'
import { assignees, holdersOf, memberName, priorityControls, proposeAssignments, type Change } from './programme/planningModel'
import { ProgrammePart } from './programme/ProgrammePart'
import { ProposalView } from './programme/ProposalView'
import { StartFieldworkDialog } from './StartFieldworkDialog'
import { TeamPart } from './team/TeamPart'
import { useIndependence } from './team/useIndependence'
import { usePlanningData } from './usePlanningData'

interface MissionPlanningTabProps {
  mission: MissionDetail
  domains: DomainWithControls[]
  excluded: Set<string>
  members: MissionMemberRow[]
  assignments: ControlAssignmentRow[]
  /** Contrôles déjà soumis : leur auditeur ne change plus. */
  submitted: Set<string>
  initialTab?: PlanningTabKey
  onRefetch: () => void
  onStarted: () => void
  onGo: (tab: MissionTab, sub?: string) => void
}

export function MissionPlanningTab({ mission, domains, excluded, members, assignments, submitted, initialTab, onRefetch, onStarted, onGo }: MissionPlanningTabProps): JSX.Element {
  const toast = useToast()
  const { profile } = useAuth()
  const data = usePlanningData(mission.id)
  const independence = useIndependence(mission.id)
  const { assignControls, assigning } = useAssignControls(onRefetch)
  const showClient = useNoteAudience(mission) !== 'internal'
  const [tab, setTab] = useState<PlanningTabKey>(initialTab ?? 'programme')
  const [proposal, setProposal] = useState<Change[] | null>(null)
  const [starting, setStarting] = useState(false)

  const scoped = useMemo(() => scopeDomains(domains, excluded), [domains, excluded])
  const index = useMemo(() => controlIndex(scoped), [scoped])
  const priority = useMemo(() => priorityControls(data.risks, index), [data.risks, index])
  const holders = useMemo(() => holdersOf(assignments, index), [assignments, index])
  const names = useMemo(() => new Map([...assignments.map((a) => [a.auditor_id, `${a.auditor?.first_name ?? ''} ${a.auditor?.last_name ?? ''}`.trim()] as const), ...members.map((m) => [m.user_id, memberName(m)] as const)]), [assignments, members])
  const people = useMemo(() => assignees(members, mission, holders), [members, mission, holders])

  if (data.loading) return <LoadingSpinner />
  if (!data.loaded) return <div className="space-y-3"><ErrorAlert message="La planification ne se charge pas. Réessayez dans un instant." /><button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={data.refetch}>Réessayer</button></div>

  const closed = mission.status === 'closure'
  const showInterviews = isStepEnabled(mission, 'planning.interviews')
  const planned = data.interviews.filter(isPlanned).length
  const covered = new Set(data.interviews.filter((i) => i.status !== 'cancelled').flatMap((i) => i.control_ids))
  const facts = teamFacts(members, independence)
  const unassigned = index.size - holders.size
  const next = planningAction({ total: index.size, unassigned, urgent: priority.filter((c) => !holders.has(c.id)).length, calendar: data.calendar.length, interviews: planned })
  const changes = proposeAssignments(scoped, holders, people)
  const items: PlanningTabItem[] = [
    { key: 'programme', label: 'Programme', count: index.size }, { key: 'calendar', label: 'Calendrier' },
    ...(showInterviews ? [{ key: 'interviews', label: 'Entretiens', count: planned } as const] : []),
    { key: 'team', label: 'Équipe', count: members.length, attention: facts.toDecide.length > 0 },
  ]
  const active = items.find((i) => i.key === tab)?.key ?? 'programme'
  const assign = (ids: string[], auditorId: string): Promise<boolean> => assignControls(mission.id, ids.map((control_id) => ({ control_id, auditor_id: auditorId })))
  const apply = async (chosen: Change[]): Promise<void> => {
    if (!(await assignControls(mission.id, chosen.map((c) => ({ control_id: c.controlId, auditor_id: c.to }))))) return
    toast.success(plural(chosen.length, 'contrôle affecté', 'contrôles affectés'))
    setProposal(null)
  }
  const act = (): void => {
    if (index.size === 0) onGo('scoping', 'scope')
    else if (unassigned > 0) setTab('programme')
    else setStarting(true)
  }

  if (proposal) {
    return <ProposalView changes={proposal} index={index} priority={new Map(priority.map((c) => [c.id, c]))} people={people} names={names} excluded={excluded.size} busy={assigning} onApply={apply} onBack={() => setProposal(null)} />
  }
  return (
    <div className="space-y-5">
      {data.error && <ErrorAlert message="Cet écran n’est pas à jour : la connexion a été interrompue. Rechargez la page." />}
      {mission.status === 'planning' && <NextActionCard action={active === 'programme' && unassigned > 0 ? { ...next, target: undefined } : next} onGo={act}
        secondary={changes.length > 0 ? { label: 'Proposer une répartition', onClick: () => setProposal(changes) } : undefined} />}
      <PlanningTabs items={items} active={active} onOpen={setTab} />
      {active === 'programme' && <ProgrammePart domains={scoped} index={index} priority={priority} holders={holders} names={names} people={people} busy={assigning} canEdit={!closed}
        interviews={showInterviews ? interviewsSummary(data.interviews, data.contacts, localToday()) : null} team={teamSummary(facts)} onAssign={assign} onOpen={setTab} />}
      {active === 'calendar' && <CalendarPart mission={mission} domains={scoped} priority={new Set(priority.map((c) => c.id))} calendar={data.calendar} canEdit={!closed} showClient={showClient} onSaved={data.refetch} />}
      {active === 'interviews' && <InterviewsPart mission={mission} interviews={data.interviews} contacts={data.contacts} members={members} names={names} index={index} priority={priority} canEdit={!closed} showClient={showClient} onChange={data.refetch} />}
      {active === 'team' && <TeamPart mission={mission} members={members} index={index} holders={holders} submitted={submitted} people={people} api={independence} canEdit={!closed} onDecided={onRefetch} />}
      {starting && <StartFieldworkDialog missionId={mission.id} auditors={people.filter((p) => p.load > 0 && p.id !== profile?.id).map((p) => p.name)} onClose={() => setStarting(false)} onRefused={onRefetch} onStarted={onStarted}
        remaining={remainingPoints(facts, data.calendar.length, showInterviews ? priority.filter((c) => !covered.has(c.id)) : [], changes.length)} />}
    </div>
  )
}
