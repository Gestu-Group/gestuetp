import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../../../hooks/useAuth'
import { MfaEnrollment } from './MfaEnrollment'
import { MfaChallenge } from './MfaChallenge'
import { MfaLoader } from './MfaShell'

// Barrière MFA montée au-dessus des routes applicatives. La MFA est obligatoire
// pour tous : un compte sans facteur vérifié est forcé à l'enrôlement ; un compte
// avec facteur doit passer le challenge (AAL2) avant tout accès.
//
// Exemptions : pages d'authentification publiques (login, définition de mot de
// passe, désinscription) - sinon on bloquerait le parcours avant même l'enrôlement.

const EXEMPT_PREFIXES = ['/login', '/set-password', '/unsubscribe']

export function MfaGate({ children }: { children: ReactNode }): JSX.Element {
  const { session, loading, aal, mfaLoading, refreshMfa } = useAuth()
  const { pathname } = useLocation()
  const userId = session?.user.id ?? null
  // Valider le premier code ouvre aussitôt l'accès : on retient le compte en cours
  // d'activation pour lui montrer la confirmation avant son espace.
  const [activating, setActivating] = useState<string | null>(null)
  if (!session && activating) setActivating(null)
  const start = useCallback(() => setActivating(userId), [userId])
  const finish = useCallback(async () => { await refreshMfa(); setActivating(null) }, [refreshMfa])

  if (EXEMPT_PREFIXES.some((p) => pathname.startsWith(p))) return <>{children}</>
  if (!session) return <>{children}</>

  const ready = !loading && !mfaLoading && aal !== null
  // Aucun facteur vérifié atteignable (next = aal1) → enrôlement obligatoire.
  if (activating === userId || (ready && aal.next === 'aal1')) return <MfaEnrollment onStart={start} onDone={finish} />
  if (!ready) return <MfaLoader />
  // Facteur présent mais session encore en AAL1 → challenge requis.
  if (aal.current === 'aal1' && aal.next === 'aal2') return <MfaChallenge />

  return <>{children}</>
}
