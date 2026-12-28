import { humanSize } from '../../../missions/uploadValidation'

/** Mêmes règles que le serveur (_shared/action-proofs.ts) et que le dossier de stockage (migration 00408). */
export const MAX_PROOF_FILES = 5
const MAX_BYTES = 32 * 1024 * 1024
const XML = 'application/vnd.openxmlformats-officedocument'
const TYPES: Record<string, string> = {
  pdf: 'application/pdf', doc: 'application/msword', docx: `${XML}.wordprocessingml.document`,
  xls: 'application/vnd.ms-excel', xlsx: `${XML}.spreadsheetml.sheet`, csv: 'text/csv', txt: 'text/plain',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
}
export const PROOF_ACCEPT = Object.keys(TYPES).map((e) => `.${e}`).join(',')

/** Type déduit du nom : le navigateur ne le connaît pas toujours, pour un CSV par exemple. */
export const proofType = (name: string): string | undefined => TYPES[(name.split('.').pop() ?? '').toLowerCase()]

/** Ajoute les fichiers acceptables et explique les refus. */
export function addProofFiles(current: File[], added: File[]): { files: File[]; refusals: string[] } {
  const files = [...current]
  const refusals: string[] = []
  for (const f of added) {
    if (files.some((x) => x.name === f.name && x.size === f.size && x.lastModified === f.lastModified)) continue
    if (!proofType(f.name)) refusals.push(`${f.name} : format non accepté.`)
    else if (f.size === 0) refusals.push(`${f.name} : ce fichier est vide.`)
    else if (f.size > MAX_BYTES) refusals.push(`${f.name} : ${humanSize(f.size)}, le maximum est 32 Mo.`)
    else if (files.length >= MAX_PROOF_FILES) refusals.push(`${f.name} : ${MAX_PROOF_FILES} fichiers au maximum.`)
    else files.push(f)
  }
  return { files, refusals }
}
