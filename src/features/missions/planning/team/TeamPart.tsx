import { useState } from 'react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { LoadingSpinner } from '../../../../components/ui/LoadingSpinner'
import { Modal } from '../../../../components/ui/Modal'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { useAuth } from '../../../../hooks/useAuth'
import { useToast } from '../../../../hooks/useToast'
import { INDEPENDENCE_LINKS } from '../../../../lib/constants'
import { supabase } from '../../../../lib/supabase'
import { useReviewLabels } from '../../../organization-settings/useReviewLabels'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { longDate } from '../../frame/missionDates'
import { ROLE_LABELS } from '../../mission-constants'
import type { ControlInfo } from '../../scoping/controls/controlIndex'
import type { MissionDetail, MissionMemberRow } from '../../useMissionDetail'
import { memberName, type Assignee } from '../programme/planningModel'
import { DecisionDialog } from './DecisionDialog'
import { DecisionsCard } from './DecisionsCard'
import { DeclarationForm } from './DeclarationForm'
import { answerState, FAILED, REFUSED } from './independenceState'
import { independenceSubject } from './independenceSubject'
import { MemberRow } from './MemberRow'
import type { IndependenceApi } from './useIndependence'

interface TeamPartProps {
  mission: MissionDetail
  members: MissionMemberRow[]
  index: Map<string, ControlInfo>
  holders: Map<string, string>
  submitted: Set<string>
  people: Assignee[]
  api: IndependenceApi
  canEdit: boolean
  onDecided: () => void
}

const ORDER = { to_decide: 0, waiting: 1, decided: 2, none: 3 }

export function TeamPart({ mission, members, index, holders, submitted, people, api, canEdit, onDecided }: TeamPartProps): JSX.Element {
  const { profile } = useAuth()
  const toast = useToast()
  const { lead, associate } = useReviewLabels()
  const [deciding, setDeciding] = useState<string | null>(null)
  const [answering, setAnswering] = useState(false)
  const [asking, setAsking] = useState(false)
  const subject = independenceSubject(mission)
  const leaders = [mission.lead_auditor_id, mission.associate_id]
  const rows = members.map((m) => ({ m, state: answerState(m.user_id, api.answers, api.decisions), answer: api.answers.find((a) => a.user_id === m.user_id) })).sort((a, b) => ORDER[a.state] - ORDER[b.state])
  const answered = rows.filter((r) => r.state !== 'waiting').length
  const never = rows.filter((r) => r.state === 'waiting' && !r.answer?.requested_at)
  const target = rows.find((r) => r.m.user_id === deciding)
  const role = (r: string): string => r === 'lead_auditor' ? lead : r === 'associate' ? associate : (ROLE_LABELS[r] ?? r)

  const ask = async (userId: string | null): Promise<void> => {
    setAsking(true)
    const { data, error } = await supabase.rpc('request_independence', { p_mission_id: mission.id, p_user_id: userId })
    setAsking(false)
    if (data === 'ok') toast.success('Demande envoyée')
    else if (data === 'recent') toast.info('Une demande est déjà partie il y a moins d’un jour.')
    else if (data !== 'none') { console.error('request_independence:', error?.message ?? data); toast.error(REFUSED[String(data)] ?? FAILED) }
    api.refetch()
  }

  if (!api.loaded) return api.error ? <ErrorAlert message="Les réponses de l’équipe ne se chargent pas. Rechargez la page." /> : <LoadingSpinner />
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className={CARD}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3"><h2 className={CARD_TITLE}>Indépendance de l&rsquo;équipe</h2><span className="text-[13px] text-gray-700">{answered} {answered > 1 ? 'réponses' : 'réponse'} sur {rows.length}</span></div>
        <p className="mt-1 text-[13px] text-gray-700">Chaque membre déclare s&rsquo;il a un lien avec {subject}. La mission avance même si une réponse manque.</p>
        {canEdit && never.length > 1 && <button type="button" className={`${SECONDARY_BUTTON} mt-3 min-h-11`} disabled={asking} onClick={() => void ask(null)}>Demander les réponses à l&rsquo;équipe</button>}
        <ul className="mt-2 divide-y divide-gray-200">
          {rows.map(({ m, state, answer }) => {
            const me = m.user_id === profile?.id
            return <MemberRow key={m.id} name={memberName(m)} role={role(m.role)} state={state} mine={me} alone={!leaders.some((l) => l && l !== m.user_id)} busy={asking} canEdit={canEdit && m.user.is_active !== false}
              detail={state === 'waiting' ? (answer?.requested_at ? `Demande envoyée le ${longDate(answer.requested_at)}` : 'Pas encore demandée') : answer?.answer === 'link' ? `${INDEPENDENCE_LINKS.find((l) => l.value === answer.link_kind)?.label}. « ${answer.details} »` : `Réponse du ${longDate(answer?.answered_at ?? '')}`}
              asked={Boolean(answer?.requested_at)} onAsk={() => void ask(m.user_id)} onAnswer={() => setAnswering(true)} onDecide={() => setDeciding(m.user_id)} />
          })}
        </ul>
      </section>
      <div className="space-y-5">
        <section className={CARD}><h2 className={CARD_TITLE}>Qui voit ces réponses</h2><p className="mt-2 text-[13px] text-gray-700">Les responsables de la mission. Le client et les autres membres ne les voient pas. Personne ne décide de son propre cas.</p></section>
        <DecisionsCard decisions={api.decisions} index={index} />
      </div>
      {target?.answer && <DecisionDialog submitted={submitted} missionId={mission.id} name={memberName(target.m)} answer={target.answer} people={people} removable={!leaders.includes(target.m.user_id)}
        controls={[...index.values()].filter((c) => holders.get(c.id) === target.m.user_id)} onClose={() => { setDeciding(null); api.refetch() }} onDecided={() => { setDeciding(null); toast.success('Décision enregistrée'); api.refetch(); onDecided() }} />}
      {answering && <Modal open onClose={() => setAnswering(false)} title={`Avez-vous un lien avec ${subject} ?`}><DeclarationForm missionId={mission.id} subject={subject} previous={api.answers.find((a) => a.user_id === profile?.id)} onCancel={() => setAnswering(false)} onSent={() => { setAnswering(false); toast.success('Réponse envoyée'); api.refetch() }} /></Modal>}
    </div>
  )
}
