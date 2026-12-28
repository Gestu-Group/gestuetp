import { useEffect, useRef } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'

/** L'action ouverte est dans l'adresse : une notification y mène directement. */
export function useOpenAction(cars: ActionPlanCAR[], reload: () => Promise<void>): [ActionPlanCAR | null, (car: ActionPlanCAR | null) => void] {
  const [params, setParams] = useSearchParams()
  const { key } = useLocation()
  const actionId = params.get('action')

  // Relu à chaque ouverture : une réponse du client a pu arriver depuis le chargement de la liste.
  const loadedKey = useRef(key)
  useEffect(() => {
    if (actionId && loadedKey.current !== key) void reload()
    loadedKey.current = key
  }, [actionId, key, reload])

  const setSelected = (car: ActionPlanCAR | null): void =>
    setParams(car ? { tab: 'action_plan', action: car.id } : { tab: 'action_plan' }, { replace: car === null })
  return [cars.find((c) => c.id === actionId) ?? null, setSelected]
}
