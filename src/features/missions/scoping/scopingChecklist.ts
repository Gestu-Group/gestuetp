import { isStepEnabled } from '../mission-constants'
import { plural } from '../../../lib/plural'
import type { MissionDetail } from '../useMissionDetail'
import type { ScopingTab } from '../missionTab'

/** Ce qui est réellement fait dans le cadrage, lu dans les données et non déduit de l'étape. */
export interface ScopingFacts {
  controls: number
  excluded: number
  actors: number
  questionnaire: { sent: boolean; answered: number; total: number }
  documents: { received: number; requested: number }
  risks: number
}

export interface ScopingItem {
  key: ScopingTab
  label: string
  detail: string
  done: boolean
  optional: boolean
  action: string
  /** Formulation de la prochaine action. */
  todo: string
}

type ScopingMission = Pick<MissionDetail, 'workflow_disabled_steps' | 'workflow_version'>

export function scopingChecklist(mission: ScopingMission, facts: ScopingFacts, showPortal: boolean): ScopingItem[] {
  const { controls, excluded, actors, questionnaire: q, documents: d, risks } = facts
  const items: ScopingItem[] = [{
    key: 'scope', label: 'Contrôles du périmètre', done: controls > 0, optional: false, action: 'Revoir', todo: 'Choisissez les contrôles du périmètre',
    detail: controls === 0 ? 'Aucun contrôle retenu' : `${plural(controls, 'contrôle retenu', 'contrôles retenus')}${excluded > 0 ? `, ${plural(excluded, 'écarté', 'écartés')}` : ''}`,
  }]
  if (isStepEnabled(mission, 'scoping.actors')) items.push({
    key: 'actors', label: 'Interlocuteurs renseignés', done: actors > 0, optional: false, action: 'Renseigner', todo: 'Renseignez les interlocuteurs',
    detail: actors > 0 ? plural(actors, 'personne', 'personnes') : 'Personne pour le moment',
  })
  if (isStepEnabled(mission, 'scoping.questionnaire')) items.push({
    key: 'questionnaire', label: showPortal ? 'Questionnaire envoyé' : 'Questionnaire lancé', done: q.sent, optional: mission.workflow_version === 'controle',
    action: 'Préparer', todo: showPortal ? 'Envoyez le questionnaire' : 'Lancez le questionnaire',
    detail: q.sent ? `${q.answered} sur ${plural(q.total, 'réponse', 'réponses')}` : showPortal ? 'Aucun envoi pour le moment' : 'Pas encore lancé',
  })
  if (isStepEnabled(mission, 'scoping.documents')) items.push({
    key: 'documents', label: showPortal ? 'Documents demandés' : 'Documents à rassembler', done: d.requested > 0, optional: false, action: showPortal ? 'Demander' : 'Choisir',
    todo: showPortal ? 'Demandez les documents utiles' : 'Choisissez les documents à rassembler',
    detail: d.requested > 0 ? `${d.received} sur ${plural(d.requested, 'reçu', 'reçus')}` : 'Aucune demande pour le moment',
  })
  if (isStepEnabled(mission, 'scoping.risks')) items.push({
    key: 'risks', label: 'Risques initiaux identifiés', done: risks > 0, optional: true, action: 'Ajouter', todo: 'Identifiez les risques initiaux',
    detail: risks > 0 ? plural(risks, 'risque', 'risques') : 'Facultatif',
  })
  return items
}

/** Première partie obligatoire encore à faire. */
export const firstMissing = (items: ScopingItem[]): ScopingItem | undefined => items.find((i) => !i.done && !i.optional)
