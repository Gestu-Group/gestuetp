import { useCallback, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { readInvokeError } from '../../../lib/edgeError'
import { useToast } from '../../../hooks/useToast'
import type { CorrectiveActionRequest } from '../../../types/database.types'

export type VerifyAction = 'accept' | 'reject' | 'request_precision' | 'accept_proof' | 'reject_proof' | 'close_without_proof'

const DONE: Record<VerifyAction, string> = {
  accept: 'Plan accepté : le client peut réaliser l\'action',
  reject: 'Réponse rejetée',
  request_precision: 'Précision demandée au client',
  accept_proof: 'Preuve acceptée, action terminée',
  reject_proof: 'Autre preuve demandée au client',
  close_without_proof: 'Action close sans preuve',
}

interface UseCARVerificationResult {
  busy: boolean
  verify: (car: Pick<CorrectiveActionRequest, 'id' | 'updated_at'>, action: VerifyAction, comment?: string) => Promise<boolean>
}

export function useCARVerification(onSuccess: () => void | Promise<void>): UseCARVerificationResult {
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const verify = useCallback(async (car: Pick<CorrectiveActionRequest, 'id' | 'updated_at'>, action: VerifyAction, comment?: string): Promise<boolean> => {
    setBusy(true)
    try {
      const { data, error } = await supabase.functions.invoke('verify-car', {
        body: { car_id: car.id, action, comment: comment ?? null, seen_at: car.updated_at },
      })
      if (error || data?.error) {
        const msg = await readInvokeError(error, data, 'Vérification impossible')
        toast.error('Vérification impossible', msg)
        return false
      }
      toast.success(DONE[action])
      await onSuccess()
      return true
    } catch (err) {
      toast.error('Vérification impossible', err)
      return false
    } finally {
      setBusy(false)
    }
  }, [toast, onSuccess])

  return { busy, verify }
}
