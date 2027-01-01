import { plural } from '../../../lib/plural'
import { isPast } from '../evidenceStatus'
import type { MissionTab } from '../missionTab'
import type { MissionDetail } from '../useMissionDetail'
import type { ControlCounts } from './missionCounts'
import { longDate } from './missionDates'
import type { ObservationCounts } from '../client-review/observationState'
import type { PlanState } from '../action-plan/planModel'

/** `sub` : partie de l'onglet, ou boîte de dialogue à ouvrir dans la revue interne. */
export interface ActionTarget { label: string; tab: MissionTab; sub?: string }

/** Revue interne : qui doit encore relire, et où en est l'accord de l'associé. */
export interface ReviewState {
  associateName: string | null
  /** Les résultats sont transmis au client avant la clôture. */
  withClient: boolean
  /** Contrôles que l'associé doit relire. */
  toAssociate: number
  agreement: 'unknown' | 'none' | 'requested' | 'given'
  /** Un accord donné a été annulé, par un renvoi ou un changement d'associé. */
  cancelled: boolean
}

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
  review: ReviewState
  clientName: string
  /** Suites de la transmission ; null si elles ne sont pas chargées. */
  followUp?: { observations: ObservationCounts; requested: boolean; returned: boolean; report: 'none' | 'missing' | 'saved' | 'delivered' } | null
  /** État du plan d'action ; null s'il n'est pas chargé. */
  plan?: PlanState | null
  /** Première partie du cadrage encore à faire. */
  scoping?: { title: string; target: ActionTarget } | null
}

const controls = (n: number): string => plural(n, 'contrôle', 'contrôles')
const idle = (title: string, detail: string, target?: ActionTarget): MissionAction => ({ id: 'other', title, detail, active: false, target })
const act = (title: string, detail: string, target: ActionTarget, id: MissionAction['id'] = 'other'): MissionAction => ({ id, title, detail, active: true, target })

/** Travail personnel sur les contrôles : décider, corriger, évaluer. */
export function personalActions(mine: MyWork, isAssociate = false): MissionAction[] {
  const list: MissionAction[] = []
  if (mine.toDecide > 0) list.push(act(`${isAssociate ? 'Relisez' : 'Validez'} ${controls(mine.toDecide)}`, 'Votre équipe attend votre décision.', { label: isAssociate ? 'Relire les contrôles' : 'Valider les contrôles', tab: 'review' }, 'validate'))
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
  const [first] = personalActions(input.mine, input.role === 'associate')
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

const designate = act('Désignez un associé', 'Il relit les résultats et donne son accord avant la suite.', { label: 'Désigner un associé', tab: 'internal_review', sub: 'associate' })

/** Contrôles validés par l'équipe : accord de l'associé, puis transmission. */
function agreementAction({ role, clientName, review, counts }: NextActionInput): MissionAction {
  const { associateName, agreement, toAssociate, withClient, cancelled } = review
  const target = (label: string, sub: string): ActionTarget => ({ label, tab: 'internal_review', sub })
  const look: ActionTarget = { label: 'Ouvrir la revue', tab: 'internal_review' }
  if (agreement === 'unknown') return idle('Votre équipe a terminé ses contrôles', 'L’accord de l’associé n’est pas encore chargé.', look)
  // Sans étape client, l'accord donné ouvre directement la clôture.
  if (agreement === 'given' && withClient) return act(`Transmettez les résultats à ${clientName}`, `${associateName ?? 'L’associé'} a donné son accord.`, target('Transmettre', 'send'))
  if (!associateName) return designate
  if (role === 'associate') return act('Donnez votre accord sur les résultats', `${cancelled ? 'L’accord précédent a été annulé. ' : ''}${plural(counts.total, 'contrôle est validé', 'contrôles sont validés')}.`, target('Donner mon accord', 'agreement'))
  const left = toAssociate > 0 ? `${plural(toAssociate, 'contrôle', 'contrôles')} à relire de son côté.` : 'Tous les contrôles sont validés.'
  if (agreement === 'requested') return idle(`${associateName} doit donner son accord`, left, look)
  return act(`Relisez l’ensemble, puis demandez l’accord de ${associateName}`, cancelled ? `L’accord précédent a été annulé. ${left}` : left, target('Demander l’accord', 'request'))
}

/** Revue interne et étape client : ce qui reste à valider, puis la suite. */
function reviewAction(input: NextActionInput): MissionAction {
  const { mission, mine, counts, returned, canClose, role, followUp } = input
  const [first] = personalActions(mine, role === 'associate')
  if (first) return first
  const toExamine = followUp?.observations.toExamine ?? 0
  if (mission.status === 'client_review' && toExamine > 0) {
    return act(`Examinez ${plural(toExamine, 'observation', 'observations')} de ${input.clientName}`, toExamine > 1 ? 'Vous décidez de les retenir ou non.' : 'Vous décidez de la retenir ou non.', { label: 'Examiner', tab: 'client_review' })
  }
  if (canClose) return closureAction(input)
  if (mission.status === 'client_review' && (followUp?.observations.correcting ?? 0) > 0) {
    return idle(`${plural(followUp?.observations.correcting ?? 0, 'contrôle est', 'contrôles sont')} en correction`, 'La clôture sera possible une fois le nouveau résultat relu.', { label: 'Suivre', tab: 'client_review' })
  }
  if (returned > 0) return idle(`${plural(returned, 'contrôle est', 'contrôles sont')} en correction`, 'Vous pourrez les valider ensuite.', { label: 'Suivre', tab: 'fieldwork' })
  const waiting = mission.status === 'internal_review' ? counts.toValidate - input.review.toAssociate : counts.toValidate
  if (waiting > 0 && mission.status === 'internal_review' && !input.review.associateName) return designate
  if (waiting > 0) return idle(`${plural(waiting, 'contrôle attend', 'contrôles attendent')} une validation`, role === 'lead' ? 'La décision revient à l’associé.' : 'La décision revient au chef de mission.', { label: 'Suivre', tab: 'review' })
  if (counts.toEvaluate > 0) return idle(`${plural(counts.toEvaluate, 'contrôle reste', 'contrôles restent')} à évaluer`, 'La revue se termine quand tout est évalué.', { label: 'Voir les travaux', tab: 'fieldwork' })
  return agreementAction(input)
}

/** Mission clôturée : préparer le plan, puis suivre les réponses, ou rien s'il a été remis. */
function planAction({ plan, clientName }: NextActionInput): MissionAction {
  const target = (label: string): ActionTarget => ({ label, tab: 'action_plan' })
  if (!plan) return idle('La mission est clôturée', 'Ouvrez le plan d’action pour voir où il en est.', target('Ouvrir le plan'))
  const { draft, counts } = plan
  if (plan.phase === 'draft') {
    const verb = plan.followUp ? 'envoyez-le' : 'remettez-le'
    if (!plan.prepared) return act(`Préparez le plan d’action, puis ${verb} au client`, 'Les actions sont proposées à partir des écarts de la mission.', target('Ouvrir le plan'))
    if (plan.empty) return idle('Aucun écart à corriger', 'La mission est terminée : il n’y a pas de plan d’action à envoyer.')
    if (draft.kept === 0) return idle('Le plan ne contient aucune action', 'Retenez un point d’attention ou remettez une action retirée pour l’envoyer.', target('Ouvrir le plan'))
    return act(`Relisez le plan, puis ${verb} au client`, `${plural(draft.kept, 'action', 'actions')} pour ${plural(draft.findings, 'écart', 'écarts')}. Le client ne voit rien avant ${plan.followUp ? 'l’envoi' : 'la remise'}.`, target(plan.followUp ? 'Envoyer le plan' : 'Remettre le plan'))
  }
  if (plan.phase === 'delivered') return idle('La mission est terminée', `Le plan d’action a été remis à ${clientName}${plan.sentAt ? ` le ${longDate(plan.sentAt)}` : ''}, sans suivi.`, target('Voir le plan'))
  if (counts.toExamine > 0) {
    const parts = [counts.proofs > 0 && plural(counts.proofs, 'preuve à vérifier', 'preuves à vérifier'), counts.answers > 0 && plural(counts.answers, 'réponse à examiner', 'réponses à examiner')].filter(Boolean)
    return act(`${plural(counts.toExamine, 'action attend', 'actions attendent')} votre décision`, `${parts.join(' et ')}.`, target('Commencer'))
  }
  if (counts.done === counts.total) return idle('Toutes les actions sont terminées', 'Le plan d’action est complet.', target('Voir le plan'))
  if (counts.late > 0) return act(`${plural(counts.late, 'action est', 'actions sont')} en retard chez le client`, 'Vous pouvez relancer les personnes concernées.', target('Voir les retards'))
  return idle(`${plural(counts.withClient, 'action est', 'actions sont')} chez le client`, 'Vous serez prévenu à chaque réponse et à chaque preuve.', target('Voir les actions'))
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
      return planAction(input)
    default:
      return reviewAction(input)
  }
}
