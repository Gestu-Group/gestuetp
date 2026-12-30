/**
 * Derniers dossiers ouverts, gardés sur l'appareil. Seuls le type, l'identifiant et la date
 * sont conservés, par personne et par organisation : le nom est relu en base à l'affichage,
 * pour qu'un dossier dont l'accès a été retiré disparaisse de lui-même.
 */
export type RecentKind = 'mission' | 'client' | 'entity'

export interface RecentFile {
  kind: RecentKind
  id: string
  /** Date d'ouverture, en millisecondes. */
  at: number
}

const PREFIX = 'gestu.recent.'
/** Plus que ce qui est affiché, pour compenser les dossiers devenus inaccessibles. */
const KEPT = 8
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const PATH = new RegExp(`^/(missions|controles|clients|assujettis|filiales)/(${UUID})/?$`, 'i')
const KIND_OF: Record<string, RecentKind> = {
  missions: 'mission', controles: 'mission', clients: 'client', assujettis: 'entity', filiales: 'entity',
}

/** Dossier désigné par une adresse, ou null si la page n'est pas celle d'un dossier. */
export function recentFromPath(pathname: string): Pick<RecentFile, 'kind' | 'id'> | null {
  const match = PATH.exec(pathname)
  return match ? { kind: KIND_OF[match[1].toLowerCase()], id: match[2].toLowerCase() } : null
}

function isRecentFile(value: unknown): value is RecentFile {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown> // objet vérifié juste au-dessus, champs contrôlés ci-dessous
  return (v.kind === 'mission' || v.kind === 'client' || v.kind === 'entity')
    && typeof v.id === 'string' && new RegExp(`^${UUID}$`, 'i').test(v.id)
    && typeof v.at === 'number' && Number.isFinite(v.at)
}

const keyOf = (userId: string, orgId: string): string => `${PREFIX}${userId}.${orgId}`

export function readRecentFiles(userId: string, orgId: string): RecentFile[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(keyOf(userId, orgId)) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isRecentFile).slice(0, KEPT) : []
  } catch {
    return []
  }
}

export function recordRecentFile(userId: string, orgId: string, file: Pick<RecentFile, 'kind' | 'id'>, now = Date.now()): void {
  const others = readRecentFiles(userId, orgId).filter((f) => f.kind !== file.kind || f.id !== file.id)
  try {
    localStorage.setItem(keyOf(userId, orgId), JSON.stringify([{ ...file, at: now }, ...others].slice(0, KEPT)))
  } catch { /* stockage indisponible : la liste reste simplement absente */ }
}

/** À la déconnexion : efface les listes de toutes les personnes passées sur cet appareil. */
export function clearRecentFiles(): void {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k))
  } catch { /* stockage indisponible */ }
}

/** « Aujourd'hui », « Hier », puis la date. */
export function openedOn(at: number, now = new Date()): string {
  const day = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const date = new Date(at)
  const days = Math.round((day(now) - day(date)) / 86_400_000)
  if (days <= 0) return "Aujourd'hui"
  if (days === 1) return 'Hier'
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric', month: 'long', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  })
}
