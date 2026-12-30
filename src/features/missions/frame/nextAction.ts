import { plural } from '../../../lib/plural'
import type { MissionTab } from '../missionTab'
import type { MissionDetail } from '../useMissionDetail'
import type { ControlCounts } from './missionCounts'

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
  mission: Pick<MissionDetail, 'status' | 'audit_conclusion'>
  role: 'lead' | 'associate' | 'auditor'
  counts: ControlCounts
  mine: MyWork
  /** Contrôles du périmètre sans auditeur. */
  unassigned: number
  returned: number
  canClose: boolean
  clientName: string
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

/** Revue interne et étape client : ce qui reste à valider, puis la suite. */
function reviewAction(input: NextActionInput): MissionAction {
  const { mission, mine, counts, returned, canClose, clientName, role } = input
  const [first] = personalActions(mine)
  if (first) return first
  if (canClose) return act('Vous pouvez clôturer la mission', mission.audit_conclusion ? 'Tous les contrôles sont validés.' : 'Rédigez d’abord la conclusion d’audit : la clôture la fige.', { label: 'Préparer la clôture', tab: 'closure' })
  if (returned > 0) return idle(`${plural(returned, 'contrôle est', 'contrôles sont')} en correction`, 'Vous pourrez les valider ensuite.', { label: 'Suivre', tab: 'fieldwork' })
  if (mission.status === 'client_review') return idle(`${clientName} examine les résultats`, `${plural(counts.toValidate, 'résultat attend', 'résultats attendent')} sa réponse.`, { label: 'Voir le suivi', tab: 'client_review' })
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
        ? act(`Affectez ${controls(unassigned)}`, 'Chaque contrôle doit avoir un auditeur avant les travaux.', { label: 'Affecter', tab: 'planning' })
        : act('Lancez les travaux', 'Tous les contrôles ont un auditeur.', { label: 'Ouvrir la planification', tab: 'planning' })
    case 'fieldwork':
      return fieldworkAction(input)
    case 'closure':
      return mission.audit_conclusion
        ? act('Suivez le plan d’action', 'Les écarts relevés y sont suivis jusqu’à leur correction.', { label: 'Ouvrir le plan', tab: 'action_plan' })
        : act('Rédigez la conclusion d’audit', 'Elle manque au rapport de cette mission.', { label: 'Rédiger', tab: 'closure' })
    default:
      return reviewAction(input)
  }
}
