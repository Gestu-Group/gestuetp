import { useCallback, useState } from 'react'
import { sendClientFiles } from '../sendClientFiles'

export interface ActionProofApi {
  sending: boolean
  error: string | null
  /** Vrai si la preuve est enregistrée. En cas d'échec, les fichiers choisis restent à l'écran. */
  send: (carId: string, files: File[], comment: string) => Promise<boolean>
}

export function useActionProof(): ActionProofApi {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const send = useCallback(async (carId: string, files: File[], comment: string): Promise<boolean> => {
    setSending(true)
    setError(null)
    const failure = await sendClientFiles('submit-car-proof', 'action-proofs', { car_id: carId }, files, { comment: comment.trim() })
    setSending(false)
    setError(failure)
    return failure === null
  }, [])
  return { sending, error, send }
}
