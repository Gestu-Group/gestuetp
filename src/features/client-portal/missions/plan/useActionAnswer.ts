import { useCallback, useState } from 'react'
import { invokeEdgeFunction } from '../../../../lib/invokeEdgeFunction'
import { TRANSPORT_ERROR } from '../results/useResultDecision'
import type { ActionAnswer } from './clientPlan'

export interface ActionAnswerApi {
  sending: boolean
  error: string | null
  /** Vrai si la réponse est enregistrée. En cas d'échec, le texte saisi reste à l'écran. */
  send: (carId: string, answer: ActionAnswer) => Promise<boolean>
}

export function useActionAnswer(): ActionAnswerApi {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = useCallback(async (carId: string, a: ActionAnswer): Promise<boolean> => {
    setSending(true)
    setError(null)
    const res = await invokeEdgeFunction('respond-car', {
      car_id: carId, action: a.action.trim(), target_date: a.targetDate, delay_reason: a.delayReason.trim(),
      responsible_id: a.responsibleId, root_cause: a.rootCause.trim(),
    })
    setSending(false)
    if (res.ok) return true
    console.error('respond-car:', res.error)
    setError(!res.error || TRANSPORT_ERROR.test(res.error) ? 'Le service ne répond pas. Réessayez dans un instant.' : res.error)
    return false
  }, [])

  return { sending, error, send }
}
