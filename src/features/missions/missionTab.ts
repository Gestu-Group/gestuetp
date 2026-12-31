import type { AssessmentStatus } from '../../types/database.types'

export const MISSION_TABS = ['overview', 'audited_risks', 'scoping', 'planning', 'fieldwork', 'review', 'internal_review', 'client_review', 'closure', 'action_plan'] as const
export type MissionTab = (typeof MISSION_TABS)[number]

// Onglets interdits aux auditeurs (rôle non-lead, non-associate). Le RLS
// (migration 00091) bloque déjà les fuites de données ; cette liste cache
// les onglets dans la navigation et redirige si l'utilisateur tape l'URL.
export const AUDITOR_FORBIDDEN_TABS: ReadonlySet<MissionTab> = new Set<MissionTab>(['scoping', 'planning', 'review', 'internal_review', 'client_review'])

export function parseMissionTab(value: string | null): MissionTab {
  return MISSION_TABS.find((t) => t === value) ?? 'overview'
}

export interface TargetAssessment { auditor_id: string | null; status: AssessmentStatus }

/** Réponse du client sur un contrôle : la personne qui doit le corriger va au contrôle, les autres au suivi. */
export function clientResponseTab(assessment: TargetAssessment | undefined, userId: string | undefined, isPrivileged: boolean): MissionTab {
  if (!isPrivileged) return 'fieldwork'
  const toCorrect = assessment?.status === 'draft' || assessment?.status === 'rejected'
  return toCorrect && assessment?.auditor_id === userId ? 'fieldwork' : 'client_review'
}

const SCOPING_TABS = ['mission', 'scope', 'actors', 'questionnaire', 'documents', 'risks', 'note'] as const
export type ScopingTab = (typeof SCOPING_TABS)[number]

/** Sous-onglet du cadrage demandé par une notification (`sub`). */
export const parseScopingTab = (value: string | null): ScopingTab | undefined => SCOPING_TABS.find((t) => t === value)

const PLANNING_TABS = { programme: 'programme', calendrier: 'calendar', entretiens: 'interviews', equipe: 'team' } as const

/** Partie de la planification désignée par une adresse, par exemple depuis une notification. */
export const parsePlanningTab = (sub: string | null): (typeof PLANNING_TABS)[keyof typeof PLANNING_TABS] | undefined =>
  Object.entries(PLANNING_TABS).find(([key]) => key === sub)?.[1]
