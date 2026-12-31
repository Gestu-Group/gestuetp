import { useMemo, useState } from 'react'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'
import { isAwaited } from '../evidenceStatus'
import { scopeDomains } from '../frame/missionCounts'
import type { ScopingTab } from '../missionTab'
import type { MissionDetail, MissionMemberRow } from '../useMissionDetail'
import { useMissionEvidenceRequests } from '../useMissionEvidenceRequests'
import { useMissionQuestionnaire } from '../useMissionQuestionnaire'
import { ActorsPart, type InvitePrefill } from './actors/ActorsPart'
import { ControlsPart } from './controls/ControlsPart'
import { DocumentsPart } from './documents/DocumentsPart'
import { FinishScoping } from './FinishScoping'
import { MissionPart } from './mission/MissionPart'
import { NotePart } from './note/NotePart'
import type { NoteTexts } from './note/noteState'
import { QuestionnairePart } from './questionnaire/QuestionnairePart'
import { SCOPE_QUESTIONS } from './questionnaire/scopeQuestions'
import { RisksPart } from './risks/RisksPart'
import { useRiskProposals } from './risks/useRiskProposals'
import { documentFacts, firstMissing, scopingChecklist } from './scopingChecklist'
import { ScopingInvite } from './ScopingInvite'
import { ScopingNav } from './ScopingNav'
import { useMissionActors } from './useMissionActors'
import { useNoteAudience } from './useNoteAudience'
import { useRemindClient } from './useRemindClient'
import { useScopingActions } from './useScopingActions'
import { useScopingData } from './useScopingData'

interface MissionScopingTabProps {
  mission: MissionDetail
  members: MissionMemberRow[]
  domains: DomainWithControls[]
  onRefetch: () => void
  /** Partie à ouvrir à l'arrivée. */
  initialSubTab?: ScopingTab
  onFinished: () => void
  onEditDate?: () => void
}

/** Le cadrage : ses parties à gauche, avec leur état réel, et la partie ouverte à droite. */
export function MissionScopingTab({ mission, members, domains, onRefetch, initialSubTab, onFinished, onEditDate }: MissionScopingTabProps): JSX.Element {
  const audience = useNoteAudience(mission)
  const showPortal = audience !== 'internal'
  const data = useScopingData(mission.id)
  const actions = useScopingActions(mission.id, data.refetch)
  // Une seule lecture par sujet : la liste des parties et leur contenu ne se contredisent jamais.
  const questionnaire = useMissionQuestionnaire(mission.id)
  const evidence = useMissionEvidenceRequests(mission.id)
  const people = useMissionActors(mission.id)
  const [chosen, setChosen] = useState<ScopingTab | undefined>(initialSubTab)
  const [inviting, setInviting] = useState<{ person?: InvitePrefill } | null>(null)
  const [invitations, setInvitations] = useState(0)
  const [noteDraft, setNoteDraft] = useState<NoteTexts | null>(null)
  const [kept, setKept] = useState<Set<string>>(new Set())
  const proposals = useRiskProposals(mission.id)
  const [askScope, setAskScope] = useState(false)

  const { requests } = evidence
  const documents = documentFacts(requests)
  const remind = useRemindClient(mission.id, questionnaire.totalCount - questionnaire.answeredCount, requests.filter((r) => isAwaited(r.status)).length)
  const excluded = useMemo(() => new Set(data.exclusions.map((e) => e.control_id)), [data.exclusions])
  const included = scopeDomains(domains, excluded).reduce((n, d) => n + d.controls.length, 0)
  const items = scopingChecklist(mission, {
    objectives: Boolean(data.scope?.objectives), notes: data.notes, controls: included, excluded: excluded.size, actors: people.actors.length, risks: data.risks.length,
    questionnaire: { sent: questionnaire.instance !== null, answered: questionnaire.answeredCount, total: questionnaire.totalCount },
    documents, unread: [...(questionnaire.error ? ['questionnaire' as const] : []), ...(evidence.error ? ['documents' as const] : []), ...(people.error ? ['actors' as const] : [])],
  }, audience)

  const firstRead = data.loading || (people.loading && people.actors.length === 0) || (questionnaire.loading && !questionnaire.instance) || (evidence.loading && requests.length === 0)
  const [ready, setReady] = useState(false)
  if (!ready && !firstRead) {
    setReady(true)
    if (!chosen) setChosen(firstMissing(items)?.key ?? 'mission')
  }
  if (!ready) return <LoadingSpinner />
  if (!data.loaded) return <div className="space-y-3"><ErrorAlert message={data.error ?? 'Le cadrage ne se charge pas.'} /><button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={data.refetch}>Réessayer</button></div>
  const closed = mission.status === 'closure'

  // Une partie retirée du modèle de mission ne s'ouvre pas, même par un ancien lien.
  const active = items.find((i) => i.key === chosen)?.key ?? 'mission'
  const canAsk = showPortal && !questionnaire.instance && items.some((i) => i.key === 'questionnaire')
  const open = (tab: ScopingTab): void => { setChosen(tab); data.refetch() }
  const scoping = mission.status === 'initialization' || mission.status === 'scoping'

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-6">
      <div className="space-y-3 lg:sticky lg:top-[calc(var(--mission-frame,140px)-0.5rem)]">
        <ScopingNav items={items} active={active} onOpen={open} />
        {scoping ? <FinishScoping missionId={mission.id} items={items} onFinished={onFinished} /> : <p className="text-[13px] text-gray-700">Cadrage terminé.</p>}
      </div>
      <div className="min-w-0 space-y-4">
        {data.error && <ErrorAlert message="Cet écran n’est pas à jour : la connexion a été interrompue. Votre saisie reste affichée." />}
        {/* Reste en place une fois ouverte : revenir vite sur cette partie ne perd ni la saisie ni son enregistrement en cours. */}
        <div hidden={active !== 'mission'}><MissionPart visible={active === 'mission'} mission={mission} scope={data.scope} onSaved={data.refetch} onContinue={() => open('scope')} onAskClient={canAsk ? () => { setAskScope(true); open('questionnaire') } : undefined} /></div>
        {active === 'scope' && <ControlsPart missionId={mission.id} domains={domains} exclusions={data.exclusions} actions={actions} canEdit={scoping || mission.status === 'planning' || mission.status === 'fieldwork'} showPortal={showPortal} kept={kept} onKeep={(id) => setKept((k) => new Set(k).add(id))} />}
        {active === 'actors' && <ActorsPart missionId={mission.id} clientOrgId={mission.client_id} showPortal={showPortal} api={people} onInvite={(person) => setInviting({ person })} invitedToken={invitations} />}
        {active === 'questionnaire' && <QuestionnairePart mission={mission} api={questionnaire} showPortal={showPortal} initialQuestions={askScope ? SCOPE_QUESTIONS : []} onLaunched={() => { onRefetch(); questionnaire.refetch() }} onRemind={remind} />}
        {active === 'documents' && <DocumentsPart missionId={mission.id} evidence={evidence} domains={domains} excluded={excluded} received={documents.received} showPortal={showPortal} onRemind={remind} />}
        {active === 'risks' && <RisksPart api={proposals} canEdit={!closed} domains={domains} excluded={excluded} risks={data.risks} actions={actions} hasAnswers={questionnaire.answeredCount > 0} onPromoted={data.refetch} />}
        {active === 'note' && <NotePart mission={mission} audience={audience} scope={data.scope} notes={data.notes} controls={included} excluded={excluded.size} people={{ team: members.length, contacts: people.actors.length }} onGo={open} onEditDate={onEditDate} onInvite={() => setInviting({})} accessToken={invitations} draft={noteDraft} onDraft={setNoteDraft} onShared={data.refetch} />}
      </div>
      {showPortal && inviting && (
        <ScopingInvite mission={mission} prefill={inviting.person} onClose={() => { setInviting(null); setInvitations((n) => n + 1) }} onInvited={() => setInvitations((n) => n + 1)}
          onContactCreated={({ name, email, jobTitle }) => {
            if (people.actors.some((a) => a.email?.toLowerCase() === email.toLowerCase())) return
            void people.add({ name, email, job_title: jobTitle ?? null, department: null, phone: null, is_primary: false })
          }} />
      )}
    </div>
  )
}
