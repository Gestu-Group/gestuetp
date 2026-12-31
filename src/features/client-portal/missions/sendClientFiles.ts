import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'
import { supabase } from '../../../lib/supabase'
import { proofType } from './plan/actionProof'

interface Upload { path: string; token: string }

/** Messages techniques de la bibliothèque, en anglais, quand la fonction n'a pas pu répondre. */
export const TRANSPORT_ERROR = /Edge Function|Failed to|fetch/i
const UNREACHABLE = 'Le service ne répond pas. Réessayez dans un instant.'

/** Appel d'une fonction du portail : message affichable en cas d'échec. */
export async function callPortal<T>(fn: string, body: Record<string, unknown>): Promise<{ data?: T; error: string | null }> {
  const res = await invokeEdgeFunction<T>(fn, body)
  if (res.ok) return { data: res.data, error: null }
  console.error(`${fn}:`, res.error)
  return { error: !res.error || TRANSPORT_ERROR.test(res.error) ? UNREACHABLE : res.error }
}

/**
 * Envoi de fichiers en deux temps : le serveur donne un emplacement par fichier (step « prepare »),
 * puis vérifie que tout est arrivé avant d'enregistrer (step « submit »). Rend un message en cas d'échec.
 */
export async function sendClientFiles(
  fn: string, bucket: string, context: Record<string, unknown>, files: File[], details: Record<string, unknown> = {},
): Promise<string | null> {
  const { data, error } = await callPortal<{ uploads: Upload[] }>(fn, { ...context, step: 'prepare', files: files.map((f) => ({ name: f.name })) })
  if (error) return error
  const uploads = data?.uploads ?? []
  if (uploads.length !== files.length) return UNREACHABLE
  for (const [i, file] of files.entries()) {
    // Le type part avec le fichier lui-même : l'option contentType est ignorée pour un File.
    const typed = new File([file], file.name, { type: proofType(file.name) })
    const { error: failure } = await supabase.storage.from(bucket).uploadToSignedUrl(uploads[i].path, uploads[i].token, typed)
    if (failure) {
      console.error(`${fn} fichier:`, failure.message)
      return `Le fichier « ${file.name} » n'a pas pu être envoyé.`
    }
  }
  return (await callPortal(fn, { ...context, ...details, step: 'submit', files: files.map((f, i) => ({ path: uploads[i].path, name: f.name })) })).error
}
