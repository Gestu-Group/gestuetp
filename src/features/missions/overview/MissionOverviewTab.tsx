import { useMemo } from 'react'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import type { MissionUserRole } from '../useMissionUserRole'
import type { MissionTab } from '../missionTab'
import type { MissionProgress } from '../useMissionProgress'
import type { ControlAssignmentRow, MissionDetail, MissionMemberRow } from '../useMissionDetail'
import type { AssessmentWithControl } from '../useAuditorAssessments'
import { useMissionEvidenceRequests } from '../useMissionEvidenceRequests'
import { countControls } from '../frame/missionCounts'
import { firstMissing } from '../scoping/scopingChecklist'
import { useScopingItems } from '../scoping/useScopingItems'
import { CalendarCard } from '../planning/calendar/CalendarCard'
import { IndependenceCard } from '../planning/team/IndependenceCard'
import { ActivityCard } from './ActivityCard'
import { AttentionCard } from './AttentionCard'
import { attentionItems } from './attentionItems'
import { AuditedRisksCard } from './AuditedRisksCard'
import { ChecklistCard } from './ChecklistCard'
import { ConformityCard } from './ConformityCard'
import { NextActionCard } from './NextActionCard'
import { OverviewUnavailable } from './OverviewUnavailable'
import { TeamCard } from './TeamCard'
import { WorkProgressCard } from './WorkProgressCard'

interface MissionOverviewTabProps {
  mission: MissionDetail
  members: MissionMemberRow[]
  assignments: ControlAssignmentRow[]
  assessments: AssessmentWithControl[]
  excluded: Set<string>
  progress: MissionProgress
  role: MissionUserRole
  /** Les évaluations ne se chargent pas. */
  failed: boolean
  onRefetch: () => void
  onGo: (tab: MissionTab, sub?: string) => void
  onEditDate?: () => void
}

export function MissionOverviewTab({ mission, members, assignments, assessments, excluded, progress, role, failed, onRefetch, onGo, onEditDate }: MissionOverviewTabProps): JSX.Element {
  const { counts, mine, conformity, domains } = progress
  const { isPrivileged } = role
  const scopingOpen = isPrivileged && (mission.status === 'initialization' || mission.status === 'scoping')
  const { requests, loading: requestsLoading, error: requestsError } = useMissionEvidenceRequests(isPrivileged ? mission.id : undefined)
  const { items, loading: itemsLoading } = useScopingItems({ mission, enabled: scopingOpen, controls: counts.total, excluded: excluded.size, requests })
  const scoping = requestsError ? null : items

  const work = useMemo(() => {
    const byPerson = new Map<string, string[]>()
    if (!isPrivileged) return new Map<string, { evaluated: number; assigned: number }>()
    for (const a of assignments) if (!excluded.has(a.control_id)) byPerson.set(a.auditor_id, [...(byPerson.get(a.auditor_id) ?? []), a.control_id])
    return new Map([...byPerson].map(([id, ids]) => [id, { evaluated: countControls(ids, assessments).evaluated, assigned: ids.length }]))
  }, [assignments, assessments, excluded, isPrivileged])

  if (failed && assessments.length === 0) return <OverviewUnavailable onRetry={onRefetch} />
  // La prochaine action dépend de ce qui manque au cadrage : ne pas en annoncer une autre entre-temps.
  if (scopingOpen && (requestsLoading || itemsLoading)) return <LoadingSpinner />

  const missing = scoping && firstMissing(scoping)
  const next = progress.nextAction(missing ? { title: missing.todo, target: { label: missing.action, tab: 'scoping', sub: missing.key } } : null)
  const attention = attentionItems({ mission, mine, next, declinedDocuments: requests.filter((r) => r.status === 'declined_by_client').length, onGo, onEditDate })
  const started = !['initialization', 'scoping', 'planning'].includes(mission.status)

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-5">
        <NextActionCard action={next} onGo={(t) => onGo(t.tab, t.sub)} />
        <IndependenceCard mission={mission} members={members} />
        {scoping && (
          <ChecklistCard title="Pour terminer le cadrage" rows={scoping.map((i) => ({ ...i, action: { label: i.action, onClick: () => onGo('scoping', i.key) } }))} />
        )}
        {started && counts.total > 0 && (
          <WorkProgressCard title={isPrivileged ? 'Avancement des travaux' : 'Avancement de vos contrôles'} counts={counts} domains={domains} />
        )}
        <AttentionCard items={attention} />
      </div>
      <div className="space-y-5">
        {conformity && started && <ConformityCard {...conformity} closed={mission.status === 'closure'} />}
        <TeamCard mission={mission} members={members} role={role} work={started ? work : new Map()} onRefetch={onRefetch} />
        <CalendarCard mission={mission} domains={domains} />
        {mission.cabinet_id !== mission.client_id && <AuditedRisksCard missionId={mission.id} onOpen={() => onGo('audited_risks')} />}
        <ActivityCard missionId={mission.id} refreshToken={mission} />
      </div>
    </div>
  )
}
