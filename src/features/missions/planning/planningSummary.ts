import { plural } from '../../../lib/plural'
import type { MissionAction } from '../frame/nextAction'
import { longDate } from '../frame/missionDates'
import type { MissionMemberRow } from '../useMissionDetail'
import { memberName, type PriorityControl } from './programme/planningModel'
import { isPlanned } from './interviews/interviewLabels'
import { answerState } from './team/independenceState'
import type { IndependenceApi } from './team/useIndependence'
import type { PlannedInterview, UsePlanningDataResult } from './usePlanningData'

/** Ce qu'il faut faire maintenant pour quitter la planification. */
export function planningAction(input: { total: number; unassigned: number; urgent: number; calendar: number; interviews: number }): MissionAction {
  const { total, unassigned, urgent, calendar, interviews } = input
  if (total === 0) return { id: 'other', active: false, title: 'Aucun contrôle à planifier', detail: 'Le périmètre est vide. Reprenez le cadrage, partie Contrôles.', target: { label: 'Ouvrir le cadrage', tab: 'scoping', sub: 'scope' } }
  if (unassigned > 0) {
    const first = urgent === 0 ? '' : urgent === 1 ? 'L’un d’eux est à examiner en premier. ' : `${urgent} sont à examiner en premier. `
    return { id: 'other', active: true, title: unassigned > 1 ? `Affectez les ${unassigned} contrôles restants` : 'Affectez le dernier contrôle', detail: `${unassigned > 1 ? first : urgent ? 'Il est à examiner en premier. ' : ''}Chaque contrôle doit avoir un responsable avant les travaux.`, target: { label: unassigned > 1 ? 'Les affecter' : 'L’affecter', tab: 'planning' } }
  }
  const facts = [`${plural(total, 'contrôle a', 'contrôles ont')} un responsable`, ...(calendar > 0 ? ['le calendrier est commencé'] : []), ...(interviews > 0 ? [plural(interviews, 'entretien est prévu', 'entretiens sont prévus')] : [])]
  return { id: 'other', active: true, title: 'Vous pouvez commencer les travaux', detail: `${facts.length > 1 ? `${facts.slice(0, -1).join(', ')} et ${facts.slice(-1)[0]}` : facts[0]}.`, target: { label: 'Commencer les travaux', tab: 'planning' } }
}

/** « 2 entretiens prévus. Le prochain est le 14 octobre à 10:00 avec Awa Exemple. » */
export function interviewsSummary(interviews: PlannedInterview[], contacts: UsePlanningDataResult['contacts'], today: string): string {
  const planned = interviews.filter(isPlanned)
  if (planned.length === 0) return 'Aucun entretien prévu.'
  const next = planned.find((i) => i.status === 'scheduled' && i.scheduled_date >= today)
  if (!next) return `${plural(planned.length, 'entretien prévu', 'entretiens prévus')}.`
  const who = next.actor_ids.map((a) => contacts.find((c) => c.id === a)?.name).filter(Boolean).join(', ')
  return `${plural(planned.length, 'entretien prévu', 'entretiens prévus')}. Le prochain est le ${longDate(next.scheduled_date, false)} à ${next.scheduled_time.slice(0, 5)}${who && ` avec ${who}`}.`
}

export interface TeamFacts { toDecide: string[]; waiting: string[] }

export function teamFacts(members: MissionMemberRow[], api: Pick<IndependenceApi, 'answers' | 'decisions' | 'loaded'>): TeamFacts {
  if (!api.loaded) return { toDecide: [], waiting: [] }
  const names = (state: string): string[] => members.filter((m) => m.user.is_active !== false && answerState(m.user_id, api.answers, api.decisions) === state).map(memberName)
  return { toDecide: names('to_decide'), waiting: names('waiting') }
}

export function teamSummary({ toDecide, waiting }: TeamFacts): string | null {
  if (toDecide.length === 1) return `${toDecide[0]} a signalé un lien. Une décision est attendue.`
  if (toDecide.length > 1) return `${toDecide.length} personnes ont signalé un lien. Une décision est attendue.`
  return waiting.length > 0 ? `${plural(waiting.length, 'déclaration d’indépendance manque', 'déclarations d’indépendance manquent')}.` : null
}

/** Points facultatifs encore ouverts au moment de commencer les travaux. */
export function remainingPoints({ toDecide, waiting }: TeamFacts, calendar: number, uncovered: PriorityControl[], unavailable: number): string[] {
  return [
    ...(unavailable > 0 ? [`${plural(unavailable, 'contrôle confié', 'contrôles confiés')} à une personne indisponible`] : []),
    ...toDecide.map((n) => `Une décision sur le lien signalé par ${n}`),
    ...(waiting.length > 3 ? [`${waiting.length} déclarations d’indépendance`] : waiting.map((n) => `La déclaration d’indépendance de ${n}`)),
    ...(calendar === 0 ? ['Le calendrier des travaux'] : []),
    ...(uncovered.length > 0 ? [`${plural(uncovered.length, 'contrôle prioritaire', 'contrôles prioritaires')} sans entretien, si un document ne suffit pas`] : []),
  ]
}
