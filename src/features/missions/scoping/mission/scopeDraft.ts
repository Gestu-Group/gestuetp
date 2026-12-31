import type { MissionScope } from '../../../../types/database.types'
import type { EngagementContext } from '../../../clients/engagementContext'

export type ScopeList = 'entities' | 'sites' | 'systems'
export type ScopeDraft = Pick<MissionScope, ScopeList> & Record<'reason' | 'objectives' | 'criteria' | 'period_start' | 'period_end' | 'out_of_scope', string>
/** Ce que la fiche du client contient déjà, proposé à cocher. */
export type ClientLists = Record<ScopeList, string[]>

export const SCOPE_LISTS: { key: ScopeList; title: string; add: string; label: string }[] = [
  { key: 'entities', title: 'Entités', add: 'Ajouter une entité', label: 'Nom de l’entité' },
  { key: 'sites', title: 'Sites', add: 'Ajouter un site', label: 'Nom du site' },
  { key: 'systems', title: 'Systèmes', add: 'Ajouter un système', label: 'Nom du système' },
]

const key = (s: string): string => s.trim().toLowerCase()

/** Réunit des listes sans doublon, casse ignorée, dans l'ordre. */
export function mergeNames(...lists: string[][]): string[] {
  const seen = new Map<string, string>()
  for (const name of lists.flat()) if (name.trim() && !seen.has(key(name))) seen.set(key(name), name.trim())
  return [...seen.values()]
}

export function clientListsOf(clientName: string, context: EngagementContext | null): ClientLists {
  return { entities: mergeNames([clientName], context?.entities ?? []), sites: mergeNames(context?.sites ?? []), systems: mergeNames(context?.it_systems ?? []) }
}

/** Première ouverture : la fiche du client et le référentiel servent de point de départ. */
export function scopeDraftOf(scope: MissionScope | null, lists: ClientLists, framework: string): ScopeDraft {
  if (!scope) return { reason: '', objectives: '', criteria: framework, ...lists, period_start: '', period_end: '', out_of_scope: '' }
  return {
    reason: scope.reason ?? '', objectives: scope.objectives ?? '', criteria: scope.criteria ?? '', out_of_scope: scope.out_of_scope ?? '',
    entities: scope.entities, sites: scope.sites, systems: scope.systems, period_start: scope.period_start ?? '', period_end: scope.period_end ?? '',
  }
}

export const periodError = (d: ScopeDraft): string | null =>
  d.period_start && d.period_end && d.period_end < d.period_start ? 'La période doit se terminer après son début.' : null

/** Noms de la mission absents de la fiche du client. */
export const missingFromClient = (d: ScopeDraft, lists: ClientLists): number =>
  SCOPE_LISTS.reduce((n, { key: k }) => n + mergeNames(lists[k], d[k]).length - lists[k].length, 0)
