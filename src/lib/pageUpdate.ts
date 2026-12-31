const LAST_RELOAD = 'gestu_update_reload'
const MIN_DELAY_MS = 30_000

/**
 * Après une mise en ligne, une page déjà ouverte demande des fichiers qui n'existent plus.
 * Vrai si un rechargement peut récupérer la nouvelle version : une seule fois par tranche
 * de 30 secondes, pour ne jamais tourner en boucle, et jamais hors connexion.
 */
export function shouldReload(now: number, last: string | null, online: boolean): boolean {
  if (!online) return false
  const previous = Number(last)
  return !last || !Number.isFinite(previous) || now - previous > MIN_DELAY_MS
}

/** Recharge la page si c'est utile. Faux si l'erreur doit être affichée. */
export function reloadForUpdate(): boolean {
  try {
    if (!shouldReload(Date.now(), sessionStorage.getItem(LAST_RELOAD), navigator.onLine)) return false
    sessionStorage.setItem(LAST_RELOAD, String(Date.now()))
  } catch {
    // Sans mémoire de session, une boucle de rechargement serait possible.
    return false
  }
  window.location.reload()
  return true
}
