import { useCallback, useEffect, useState } from 'react'
import { useMfa } from './useMfa'
import type { TotpFactor } from './useMfa'

interface UseTotpFactors {
  factors: TotpFactor[]
  loading: boolean
  /** La liste n'a pas pu être lue : ne pas l'afficher comme vide. */
  failed: boolean
  reload: () => void
}

/** Appareils de double vérification du compte connecté. */
export function useTotpFactors(): UseTotpFactors {
  const { listTotpFactors } = useMfa()
  // Undefined : pas encore lue. Null : lecture impossible.
  const [list, setList] = useState<TotpFactor[] | null | undefined>(undefined)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    void listTotpFactors().then((result) => { if (!cancelled) setList(result) })
    return () => { cancelled = true }
  }, [listTotpFactors, attempt])

  const reload = useCallback((): void => {
    setList((previous) => previous ?? undefined)
    setAttempt((a) => a + 1)
  }, [])

  return { factors: list ?? [], loading: list === undefined, failed: list === null, reload }
}
