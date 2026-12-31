import { useCallback, useState } from 'react'
import { callPortal, sendClientFiles } from '../sendClientFiles'

export interface NewObservation { kind: 'reconsider' | 'reserve'; text: string; file: File | null }

export interface SendObservationApi {
  sending: boolean
  error: string | null
  /** Vrai si l'observation est enregistrée. En cas d'échec, la saisie reste à l'écran. */
  send: (assessmentId: string, observation: NewObservation) => Promise<boolean>
}

export function useSendObservation(): SendObservationApi {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const send = useCallback(async (assessmentId: string, { kind, text, file }: NewObservation): Promise<boolean> => {
    setSending(true)
    setError(null)
    const fn = 'client-review-assessment'
    const context = { assessment_id: assessmentId }
    const details = { kind, text: text.trim() }
    const failure = file
      ? await sendClientFiles(fn, 'observation-files', context, [file], details)
      : (await callPortal(fn, { ...context, ...details, step: 'submit' })).error
    setSending(false)
    setError(failure)
    return failure === null
  }, [])
  return { sending, error, send }
}
