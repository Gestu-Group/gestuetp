import { useCallback, useState } from 'react'
import { invokeEdgeFunction } from '../../../../lib/invokeEdgeFunction'
import { supabase } from '../../../../lib/supabase'
import { TRANSPORT_ERROR } from '../results/useResultDecision'
import { proofType } from './actionProof'

interface Upload { path: string; token: string }

export interface ActionProofApi {
  sending: boolean
  error: string | null
  /** Vrai si la preuve est enregistrée. En cas d'échec, les fichiers choisis restent à l'écran. */
  send: (carId: string, files: File[], comment: string) => Promise<boolean>
}

const UNREACHABLE = 'Le service ne répond pas. Réessayez dans un instant.'

/** Le serveur donne un emplacement par fichier, puis vérifie que tout est arrivé avant d'enregistrer. */
async function sendProof(carId: string, files: File[], comment: string): Promise<string | null> {
  const call = async <T,>(body: Record<string, unknown>): Promise<{ data?: T; error: string | null }> => {
    const res = await invokeEdgeFunction<T>('submit-car-proof', { car_id: carId, ...body })
    if (res.ok) return { data: res.data, error: null }
    console.error('submit-car-proof:', res.error)
    return { error: !res.error || TRANSPORT_ERROR.test(res.error) ? UNREACHABLE : res.error }
  }
  const { data, error } = await call<{ uploads: Upload[] }>({ step: 'prepare', files: files.map((f) => ({ name: f.name })) })
  if (error) return error
  const uploads = data?.uploads ?? []
  if (uploads.length !== files.length) return UNREACHABLE
  for (const [i, file] of files.entries()) {
    // Le type part avec le fichier lui-même : l'option contentType est ignorée pour un File.
    const typed = new File([file], file.name, { type: proofType(file.name) })
    const { error: failure } = await supabase.storage.from('action-proofs')
      .uploadToSignedUrl(uploads[i].path, uploads[i].token, typed)
    if (failure) {
      console.error('useActionProof fichier:', failure.message)
      return `Le fichier « ${file.name} » n'a pas pu être envoyé.`
    }
  }
  return (await call({ step: 'submit', comment, files: files.map((f, i) => ({ path: uploads[i].path, name: f.name })) })).error
}

export function useActionProof(): ActionProofApi {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const send = useCallback(async (carId: string, files: File[], comment: string): Promise<boolean> => {
    setSending(true)
    setError(null)
    const failure = await sendProof(carId, files, comment.trim())
    setSending(false)
    setError(failure)
    return failure === null
  }, [])
  return { sending, error, send }
}
