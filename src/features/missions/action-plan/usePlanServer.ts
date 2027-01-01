import { useCallback, useState } from 'react'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'

export type DecisionAction = 'accept' | 'reject' | 'request_precision' | 'accept_proof' | 'reject_proof' | 'close_without_proof'

/** Résultat d'un envoi : `error` est déjà lisible par l'utilisateur. */
export interface SendResult { error: string | null; count: number; informed: number }

export interface PlanServerApi {
  busy: boolean
  send: (days: number, seenAt: string) => Promise<SendResult>
  openFollowUp: (days: number) => Promise<SendResult>
  remind: (carId: string) => Promise<SendResult>
  decide: (car: { id: string; updated_at: string }, action: DecisionAction, comment: string) => Promise<SendResult>
}

const UNREACHABLE = 'Le service ne répond pas. Réessayez dans un instant.'

/** Ce qui prévient le client passe par le serveur. */
export function usePlanServer(missionId: string): PlanServerApi {
  const [busy, setBusy] = useState(false)

  const run = useCallback(async (fn: string, body: Record<string, unknown>): Promise<SendResult> => {
    setBusy(true)
    const res = await invokeEdgeFunction<{ count?: number; informed?: number }>(fn, body)
    setBusy(false)
    if (!res.ok) {
      console.error(`${fn}:`, res.error)
      return { error: res.status && res.error ? res.error : UNREACHABLE, count: 0, informed: 0 }
    }
    return { error: null, count: res.data?.count ?? 0, informed: res.data?.informed ?? 0 }
  }, [])
  const plan = (body: Record<string, unknown>): Promise<SendResult> => run('generate-action-plan', { mission_id: missionId, ...body })

  return {
    busy,
    send: (days, seenAt) => plan({ action: 'send', response_days: days, seen_at: seenAt }),
    openFollowUp: (days) => plan({ action: 'open_follow_up', response_days: days }),
    remind: (carId) => plan({ action: 'remind', car_id: carId }),
    decide: (car, action, comment) => run('verify-car', { car_id: car.id, action, comment: comment.trim() || null, seen_at: car.updated_at }),
  }
}

/** Dit franchement si personne n'a pu être prévenu. */
export const informedText = (n: number): string =>
  n === 0 ? 'Personne n’a été prévenu : vérifiez les accès au portail dans le cadrage.' : n === 1 ? 'Une personne est prévenue.' : `${n} personnes sont prévenues.`
