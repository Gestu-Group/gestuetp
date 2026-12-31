import type { DomainWithControls } from '../../../frameworks/useFrameworkDetail'

export interface ControlInfo { id: string; code: string; name: string; domain: string }

export const controlIndex = (domains: DomainWithControls[]): Map<string, ControlInfo> =>
  new Map(domains.flatMap((d) => d.controls.map((c) => [c.id, { id: c.id, code: c.code, name: c.name, domain: d.name }] as const)))

/** Sans accents ni majuscules, pour chercher comme on écrit. */
export const plain = (s: string): string => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export const matches = (c: Pick<ControlInfo, 'code' | 'name'>, query: string): boolean => plain(`${c.code} ${c.name}`).includes(plain(query.trim()))

const EMPTY_WORDS = new Set(['aucun', 'aucune', 'dans', 'pour', 'avec', 'sans', 'entre', 'leurs', 'jamais', 'toujours', 'seul', 'seule', 'risque', 'absence', 'manque', 'securite', 'systeme', 'systemes', 'information', 'gestion'])
// Le début du mot suffit : « sauvegarde » retrouve « sauvegardes », « administrateur » retrouve « administration ».
const stems = (text: string): string[] => plain(text).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !EMPTY_WORDS.has(w)).map((w) => w.slice(0, 7))

/** Contrôles dont le nom partage des mots avec le risque, du plus proche au moins proche. L'auditeur confirme. */
export function suggestControls(text: string, controls: ControlInfo[], limit = 5): ControlInfo[] {
  const wanted = new Set(stems(text))
  if (wanted.size === 0) return []
  return controls
    .map((c) => ({ c, score: new Set(stems(c.name).filter((w) => wanted.has(w))).size }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.c)
}
