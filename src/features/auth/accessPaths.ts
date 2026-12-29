/** Pages d'accès, ouvertes avant la fin de la connexion : aucune barrière ni accueil par-dessus. */
const ACCESS_PATHS = ['/login', '/set-password', '/unsubscribe']

export function isAccessPath(pathname: string): boolean {
  return ACCESS_PATHS.some((p) => pathname.startsWith(p))
}
