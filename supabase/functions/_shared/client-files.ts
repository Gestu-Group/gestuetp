import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { newProofPath } from './action-proofs.ts'

/** Dépôt de fichiers par un client : emplacements choisis par le serveur, dossier propre à la personne. */

/** Fichiers envoyés mais pas encore enregistrés, par personne et par dossier. */
const MAX_LOOSE_FILES = 20

/** Un droit d'envoi par fichier, à un emplacement choisi ici. Il ne permet pas de remplacer un fichier. */
export async function prepareUploads(admin: SupabaseClient, bucket: string, folder: string, names: string[]): Promise<{ path: string; token: string }[]> {
  return await Promise.all(names.map(async (name) => {
    const { data, error } = await admin.storage.from(bucket).createSignedUploadUrl(newProofPath(folder, name))
    if (error) throw new Error(`envoi: ${error.message}`)
    return { path: data.path, token: data.token }
  }))
}

/**
 * Retire les fichiers déposés il y a plus d'une heure et jamais enregistrés (`kept` : chemins à garder).
 * Faux si le dossier reste trop plein : une personne ne peut pas le remplir sans fin.
 */
export async function makeRoom(admin: SupabaseClient, bucket: string, folder: string, kept: Set<string>): Promise<boolean> {
  const { data: objects, error } = await admin.storage.from(bucket)
    .list(folder, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } })
  if (error) throw new Error(`dossier: ${error.message}`)
  const loose = objects.filter((o) => !kept.has(`${folder}/${o.name}`))
  const expired = loose.filter((o) => o.created_at !== null && Date.parse(o.created_at) < Date.now() - 3_600_000)
  if (expired.length > 0) {
    const { error: removeError } = await admin.storage.from(bucket).remove(expired.map((o) => `${folder}/${o.name}`))
    if (removeError) console.error('[client-files] nettoyage:', removeError.message)
  }
  return loose.length - expired.length < MAX_LOOSE_FILES
}
