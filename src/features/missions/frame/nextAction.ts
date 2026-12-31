import { plural } from '../../../lib/plural'
import { isPast } from '../evidenceStatus'
import type { MissionTab } from '../missionTab'
import type { MissionDetail } from '../useMissionDetail'
import type { ControlCounts } from './missionCounts'
import { longDate } from './missionDates'
import type { ObservationCounts } from '../client-review/observationState'

export interface ActionTarget { label: string; tab: MissionTab; sub?: string }

export interface MissionAction {
  /** Sert à ne pas répéter la même action ailleurs sur la page. */
  id: 'validate' | 'correct' | 'evaluate' | 'other'
  title: string
  detail: string
  /** `false` : rien à faire pour cette personne. */
  active: boolean
  target?: ActionTarget
}

export interface MyWork { assigned: number; toEvaluate: number; returned: number; toDecide: number }

export interface NextActionInput {
  mission: Pick<MissionDetail, 'status' | 'audit_conclusion' | 'observations_due_date'>
  /** « associate » si la personne tient les deux rôles. */
  role: 'lead' | 'associate' | 'auditor'
  /** Chef de mission et associé à la fois. */
  alsoAssociate?: boolean
  counts: ControlCounts
  mine: MyWork
  /** Contrôles du périmètre sans auditeur. */
  unassigned: number
  returned: number
  canClose: boolean
  clientName: string
  /** Suites de la transmission ; null si elles ne sont pas chargées. */
  followUp?: { observations: ObservationCounts; requested: boolean; returned: boolean; report: 'none' | 'missing' | 'saved' | 'delivered' } | null
  /** Première partie du cadrage encore à faire. */
  scoping?: { title: string; target: ActionTarget } | null
}

const controls = (n: number): string => plural(n, 'contrôle', 'contrôles')
const idle = (title: string, detail: string, target?: ActionTarget): MissionAction => ({ id: 'other', title, detail, active: false, target })
const act = (title: string, detail: string, target: ActionTarget, id: MissionAction['id'] = 'other'): MissionAction => ({ id, title, detail, active: true, target })

/** Travail personnel sur les contrôles : décider, corriger, évaluer. */
export function personalActions(mine: MyWork): MissionAction[] {
  const list: MissionAction[] = []
  if (mine.toDecide > 0) list.push(act(`Validez ${controls(mine.toDecide)}`, 'Votre équipe attend votre décision.', { label: 'Valider les contrôles', tab: 'review' }, 'validate'))
  if (mine.returned > 0) list.push(act(`Corrigez ${plural(mine.returned, 'contrôle renvoyé', 'contrôles renvoyés')}`, 'Le motif est indiqué sur chaque contrôle.', { label: 'Corriger', tab: 'fieldwork' }, 'correct'))
  if (mine.toEvaluate > 0) list.push(act(`Évaluez ${controls(mine.toEvaluate)}`, `Sur ${plural(mine.assigned, 'contrôle affecté', 'contrôles affectés')} à votre nom.`, { label: 'Reprendre', tab: 'fieldwork' }, 'evaluate'))
  return list
}

function auditorAction({ mission, mine }: NextActionInput): MissionAction {
  const [first] = personalActions(mine)
  if (mission.status === 'closure') return idle('La mission est clôturée', 'Les résultats restent consultables.', { label: 'Voir les résultats', tab: 'closure' })
  if (mine.assigned === 0) return idle('Aucun contrôle ne vous est affecté', 'Le chef de mission répartit les contrôles pendant la planification.')
  if (['initialization', 'scoping', 'planning'].includes(mission.status)) return idle('Les travaux n’ont pas commencé', `${plural(mine.assigned, 'contrôle vous est déjà affecté', 'contrôles vous sont déjà affectés')}.`)
  return first ?? idle('Vous avez soumis tous vos contrôles', 'Ils attendent la validation de vos responsables.', { label: 'Revoir mes contrôles', tab: 'fieldwork' })
}

function fieldworkAction(input: NextActionInput): MissionAction {
  const [first] = personalActions(input.mine)
  if (first) return first
  if (input.counts.toEvaluate > 0) return idle(`Votre équipe évalue encore ${controls(input.counts.toEvaluate)}`, 'La revue interne suivra.', { label: 'Voir les travaux', tab: 'fieldwork' })
  return act('Lancez la revue interne', 'Tous les contrôles sont évalués.', { label: 'Ouvrir les travaux', tab: 'fieldwork' })
}

/** Tout est validé : le chef prépare la clôture, l'associé la prononce. */
function closureAction({ role, alsoAssociate, followUp, mission, clientName }: NextActionInput): MissionAction {
  const target: ActionTarget = { label: 'Préparer la clôture', tab: 'closure' }
  const open: ActionTarget = { label: 'Ouvrir la clôture', tab: 'closure' }
  if (alsoAssociate) return act('Vous pouvez clôturer la mission', 'Rédigez la conclusion, relisez le rapport, puis clôturez.', open)
  if (role === 'associate') {
    if (followUp?.requested) return act('Relisez la conclusion, puis clôturez la mission', 'Le chef de mission a préparé la clôture.', open)
    return idle('Le chef de mission prépare la clôture', 'Vous serez prévenu quand la conclusion sera prête.', open)
  }
  if (followUp?.requested) return idle('L’associé doit clôturer la mission', 'La conclusion lui a été transmise.', open)
  if (followUp?.returned) return act('Reprenez la conclusion d’audit', 'L’associé demande une modification avant de clôturer.', target)
  const { observations } = followUp ?? {}
  if (mission.status !== 'client_review' || !observations || observations.total > 0) {
    return act('Vous pouvez préparer la clôture', 'Rédigez la conclusion, puis demandez la clôture à l’associé.', target)
  }
  const due = mission.observations_due_date
  const waiting = due && !isPast(due)
  return act('Vous pouvez préparer la clôture', waiting
    ? `${clientName} peut envoyer ses observations jusqu’au ${longDate(due)}. Sa réponse n’est pas obligatoire.`
    : `${clientName} n’a envoyé aucune observation. Sa réponse n’est pas obligatoire.`, target)
}

/** Revue interne et étape client : ce qui reste à valider, puis la suite. */
function reviewAction(input: NextActionInput): MissionAction {
  const { mission, mine, counts, returned, canClose, clientName, role, followUp } = input
  const [first] = personalActions(mine)
  if (first) return first
  const toExamine = followUp?.observations.toExamine ?? 0
  if (mission.status === 'client_review' && toExamine > 0) {
    return act(`Examinez ${plural(toExamine, 'observation', 'observations')} de ${clientName}`, toExamine > 1 ? 'Vous décidez de les retenir ou non.' : 'Vous décidez de la retenir ou non.', { label: 'Examiner', tab: 'client_review' })
  }
  if (canClose) return closureAction(input)
  if (mission.status === 'client_review' && (followUp?.observations.correcting ?? 0) > 0) {
    return idle(`${plural(followUp?.observations.correcting ?? 0, 'contrôle est', 'contrôles sont')} en correction`, 'La clôture sera possible une fois le nouveau résultat relu.', { label: 'Suivre', tab: 'client_review' })
  }
  if (returned > 0) return idle(`${plural(returned, 'contrôle est', 'contrôles sont')} en correction`, 'Vous pourrez les valider ensuite.', { label: 'Suivre', tab: 'fieldwork' })
  if (counts.toValidate > 0) return idle(`${plural(counts.toValidate, 'contrôle attend', 'contrôles attendent')} une validation`, role === 'lead' ? 'La décision revient à l’associé.' : 'La décision revient au chef de mission.', { label: 'Suivre', tab: 'review' })
  if (counts.toEvaluate > 0) return idle(`${plural(counts.toEvaluate, 'contrôle reste', 'contrôles restent')} à évaluer`, 'La revue se termine quand tout est évalué.', { label: 'Voir les travaux', tab: 'fieldwork' })
  return act(`Transmettez les résultats à ${clientName}`, 'Tous les contrôles sont validés.', { label: 'Relire et transmettre', tab: 'internal_review' })
}

export function computeNextAction(input: NextActionInput): MissionAction {
  const { mission, role, scoping, unassigned } = input
  if (role === 'auditor') return auditorAction(input)
  switch (mission.status) {
    case 'initialization':
    case 'scoping':
      return scoping
        ? act(scoping.title, 'Cette partie du cadrage prépare les travaux de votre équipe.', scoping.target)
        : act('Terminez le cadrage', 'La planification commence ensuite.', { label: 'Ouvrir le cadrage', tab: 'scoping' })
    case 'planning':
      return unassigned > 0
        ? act(`Affectez ${unassigned > 1 ? `les ${unassigned} contrôles restants` : 'le dernier contrôle'}`, 'Chaque contrôle doit avoir un responsable avant les travaux.', { label: 'Affecter', tab: 'planning' })
        : act('Vous pouvez commencer les travaux', 'Tous les contrôles ont un responsable.', { label: 'Ouvrir la planification', tab: 'planning' })
    case 'fieldwork':
      return fieldworkAction(input)
    case 'closure':
      if (!mission.audit_conclusion) return act('Rédigez la conclusion d’audit', 'Elle manque au rapport de cette mission.', { label: 'Rédiger', tab: 'closure' })
      if (role === 'associate' && input.followUp?.report === 'missing') return act('Enregistrez le rapport final', 'Il est conservé avec la mission et ne change plus ensuite.', { label: 'Ouvrir la clôture', tab: 'closure' })
      if (role === 'associate' && input.followUp?.report === 'saved') return act(`Remettez le rapport à ${input.clientName}`, 'Le rapport final est enregistré.', { label: 'Ouvrir la clôture', tab: 'closure' })
      return act('Suivez le plan d’action', 'Les écarts relevés y sont suivis jusqu’à leur correction.', { label: 'Ouvrir le plan', tab: 'action_plan' })
    default:
      return reviewAction(input)
  }
}
