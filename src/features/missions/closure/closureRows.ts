import { plural } from '../../../lib/plural'
import type { ObservationCounts } from '../client-review/observationState'
import type { ControlCounts } from '../frame/missionCounts'
import { longDate } from '../frame/missionDates'
import { hasClientReviewPhase } from '../mission-constants'
import type { MissionTab } from '../missionTab'
import type { ChecklistRow } from '../overview/ChecklistCard'
import type { MissionDetail } from '../useMissionDetail'

interface RowsInput {
  mission: MissionDetail
  counts: ControlCounts
  observations: ObservationCounts
  hasConclusion: boolean
  /** L'associé a donné son accord ; exigé avant la transmission, ou ici sans étape client. */
  agreed: boolean
  onGo: (tab: MissionTab) => void
}

/** Résultats encore à transmettre au client avant de pouvoir clôturer. */
const needsSending = (mission: MissionDetail): boolean => hasClientReviewPhase(mission) && mission.status !== 'client_review' && mission.status !== 'closure'

function observationRow({ observations: o, onGo }: RowsInput): ChecklistRow {
  const detail = o.total === 0 ? 'Aucune reçue. La réponse du client n’est pas obligatoire.'
    : o.toExamine > 0 ? `${plural(o.toExamine, 'reste', 'restent')} à examiner sur ${o.total}`
      : `${plural(o.total, 'examinée', 'examinées')}${o.reserves > 0 ? `, dont ${plural(o.reserves, 'réserve', 'réserves')}` : ''}`
  return { key: 'observations', label: 'Observations du client', detail, done: o.toExamine === 0, action: { label: 'Examiner', onClick: () => onGo('client_review') } }
}

function build(input: RowsInput): ChecklistRow[] {
  const { mission, counts, hasConclusion, onGo } = input
  const unsent = needsSending(mission)
  const agreement: ChecklistRow = { key: 'accord', label: 'Accord de l’associé', detail: input.agreed ? 'Donné' : 'À donner dans la revue interne', done: input.agreed, action: { label: 'Ouvrir', onClick: () => onGo('internal_review') } }
  const sent: ChecklistRow = {
    key: 'transmission', label: 'Résultats transmis au client', done: !unsent,
    detail: unsent ? 'À faire depuis la revue interne' : mission.results_sent_at ? `Le ${longDate(mission.results_sent_at)}` : 'Fait',
    action: { label: 'Ouvrir', onClick: () => onGo('internal_review') },
  }
  return [
    { key: 'controles', label: 'Contrôles validés', detail: `${counts.approved} sur ${counts.total}`, done: counts.total > 0 && counts.approved === counts.total, action: { label: 'Voir', onClick: () => onGo('review') } },
    ...(mission.status === 'internal_review' ? [agreement] : []),
    ...(hasClientReviewPhase(mission) ? [sent, ...(unsent ? [] : [observationRow(input)])] : []),
    { key: 'conclusion', label: 'Conclusion d’audit', detail: hasConclusion ? 'Rédigée' : 'À enregistrer', done: hasConclusion },
  ]
}

export const closureRows = { build, needsSending }
