import { useCallback, useState } from 'react'

const storageKey = (missionId: string, userId: string): string => `gestu:review-points:${missionId}:${userId}`

function read(key: string): Set<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return new Set(Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [])
  } catch { return new Set() }
}

/** Points déjà vérifiés par cette personne, sur cet appareil. Un simple repère : ils ne bloquent rien. */
export function useCheckedPoints(missionId: string, userId: string): { checked: Set<string>; check: (key: string) => void } {
  const key = storageKey(missionId, userId)
  const [checked, setChecked] = useState(() => read(key))
  const check = useCallback((point: string): void => {
    setChecked((prev) => {
      const next = new Set(prev).add(point)
      try { localStorage.setItem(key, JSON.stringify([...next])) } catch { /* stockage indisponible : le repère vaut pour cette visite */ }
      return next
    })
  }, [key])
  return { checked, check }
}
