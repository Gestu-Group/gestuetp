import { plural } from '../../../lib/plural'
import type { ScopingTab } from '../missionTab'
import { isStepEnabled } from '../mission-constants'
import type { MissionDetail } from '../useMissionDetail'
import { isAwaited } from '../evidenceStatus'
import type { MissionEvidenceRequest } from '../../../types/database.types'
import { noteDetail, type NoteAudience } from './note/noteState'
import type { SharedNote } from './useScopingData'

/** Ce qui est réellement fait dans le cadrage, lu dans les données et non déduit de l'étape. */
export interface ScopingFacts {
  /** Objectifs de la mission écrits. */
  objectives: boolean
  controls: number
  excluded: number
  actors: number
  questionnaire: { sent: boolean; answered: number; total: number }
  documents: DocumentFacts
  risks: number
  notes: SharedNote[]
  /** Parties dont la lecture a échoué : ni faites, ni à faire. */
  unread?: ScopingTab[]
}

/** `open` : documents attendus, ou absences sur lesquelles l'équipe doit se prononcer. */
export interface DocumentFacts { received: number; requested: number; open: number }
export const documentFacts = (requests: MissionEvidenceRequest[]): DocumentFacts => ({
  requested: requests.length, received: requests.filter((r) => r.status === 'uploaded').length,
  open: requests.filter((r) => isAwaited(r.status) || r.status === 'declined_by_client').length,
})

export interface ScopingItem {
  key: ScopingTab
  label: string
  detail: string
  /** Fait par l'équipe. */
  done: boolean
  /** Fait par l'équipe, mais une réponse est encore attendue. */
  waiting: boolean
  /** Rien ne la rappelle à la fin du cadrage. */
  optional: boolean
  /** Bloque la fin du cadrage (même règle en base : finish_scoping). */
  required: boolean
  action: string
  /** Formulation de la prochaine action. */
  todo: string
}

type ScopingMission = Pick<MissionDetail, 'workflow_disabled_steps' | 'workflow_version'>

export function scopingChecklist(mission: ScopingMission, facts: ScopingFacts, audience: NoteAudience): ScopingItem[] {
  const { controls, excluded, actors, questionnaire: q, documents: d, risks, notes } = facts
  const showPortal = audience !== 'internal'
  const items: Omit<ScopingItem, 'required'>[] = [{
    key: 'mission', label: 'Mission', done: facts.objectives, waiting: false, optional: false, action: 'Décrire', todo: 'Décrivez la mission et ses objectifs',
    detail: facts.objectives ? 'Objectifs décrits' : 'Objectifs à écrire',
  }, {
    key: 'scope', label: 'Contrôles', done: controls > 0, waiting: false, optional: false, action: 'Revoir', todo: 'Choisissez les contrôles du périmètre',
    detail: controls === 0 ? 'Aucun contrôle retenu' : `${controls} inclus${excluded > 0 ? `, ${plural(excluded, 'exclu', 'exclus')}` : ''}`,
  }]
  if (isStepEnabled(mission, 'scoping.actors')) items.push({
    key: 'actors', label: 'Interlocuteurs', done: actors > 0, waiting: false, optional: false, action: 'Renseigner', todo: 'Renseignez les interlocuteurs',
    detail: actors > 0 ? plural(actors, 'personne', 'personnes') : 'Personne pour le moment',
  })
  if (isStepEnabled(mission, 'scoping.questionnaire')) items.push({
    key: 'questionnaire', label: 'Questionnaire', done: q.sent, waiting: q.sent && q.answered < q.total, optional: mission.workflow_version === 'controle',
    action: 'Préparer', todo: showPortal ? 'Envoyez le questionnaire' : 'Lancez le questionnaire',
    detail: q.sent ? `${plural(q.answered, 'réponse', 'réponses')} sur ${q.total}` : showPortal ? 'À envoyer' : 'À lancer',
  })
  if (isStepEnabled(mission, 'scoping.documents')) items.push({
    key: 'documents', label: 'Documents', done: d.requested > 0, waiting: d.open > 0, optional: false, action: showPortal ? 'Demander' : 'Choisir',
    todo: showPortal ? 'Demandez les documents utiles' : 'Choisissez les documents à rassembler',
    detail: d.requested > 0 ? `${plural(d.received, 'reçu', 'reçus')} sur ${d.requested}` : 'Aucune demande pour le moment',
  })
  if (isStepEnabled(mission, 'scoping.risks')) items.push({
    key: 'risks', label: 'Risques initiaux', done: risks > 0, waiting: false, optional: true, action: 'Ajouter', todo: 'Identifiez les risques initiaux',
    detail: risks > 0 ? plural(risks, 'risque', 'risques') : 'Aucun pour le moment',
  })
  const last = notes[0]
  items.push({
    key: 'note', label: 'Note de cadrage', done: notes.length > 0, waiting: Boolean(last?.approval_requested && last.response !== 'agreed'), optional: false,
    action: 'Relire', todo: showPortal ? 'Relisez la note de cadrage, puis partagez-la' : 'Relisez la note de cadrage, puis enregistrez-la', detail: noteDetail(notes, audience),
  })
  return items.map((i) => ({ ...i, required: i.key === 'scope' })).map((i) => (facts.unread?.includes(i.key) ? { ...i, done: false, waiting: false, detail: 'Non chargé, rechargez la page' } : i))
}

/** Ce que la fin du cadrage attend de chaque partie. */
export const needLabel = (i: ScopingItem): string => (i.required ? 'Obligatoire' : i.optional ? 'Facultatif' : 'Conseillé')

/** Première partie obligatoire ou conseillée encore à faire. */
export const firstMissing = (items: ScopingItem[]): ScopingItem | undefined => items.find((i) => !i.done && !i.optional)
