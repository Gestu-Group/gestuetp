/** Fichiers joints à la preuve d'une action corrective. Le navigateur ne choisit jamais l'emplacement. */

export const PROOF_BUCKET = 'action-proofs'
export const MAX_PROOF_FILES = 5
export const MAX_PROOF_BYTES = 32 * 1024 * 1024
/** Mêmes formats que le portail (actionProof.ts) et que le dossier de stockage (migration 00408). */
export const PROOF_EXTENSIONS = ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'csv', 'txt', 'png', 'jpg', 'jpeg', 'webp']

export interface ProofFile {
  path: string
  name: string
  size: number
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const extensionOf = (name: string): string => (name.split('.').pop() ?? '').toLowerCase()

/** Noms annoncés par le navigateur, ou null si l'un d'eux n'est pas acceptable. */
export function readNames(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_PROOF_FILES) return null
  // Caractères de contrôle refusés : le nom est affiché et sert au téléchargement.
  const names = raw.map((f) => isRecord(f) && typeof f.name === 'string' ? f.name.trim() : '')
  // deno-lint-ignore no-control-regex
  return names.every((n) => n.length > 0 && n.length <= 255 && !/[\u0000-\u001f\u007f/\\]/.test(n) && PROOF_EXTENSIONS.includes(extensionOf(n))) ? names : null
}

/** Dossier propre à une action et à la personne qui envoie. */
export const proofFolder = (missionId: string, actionId: string, userId: string): string => `${missionId}/${actionId}/${userId}`

export const newProofPath = (folder: string, name: string): string => `${folder}/${crypto.randomUUID()}.${extensionOf(name)}`

/**
 * Rapproche les fichiers annoncés de ceux réellement reçus dans le dossier.
 * Null si un fichier manque, est vide, trop lourd, répété, ou se trouve ailleurs.
 */
export function matchReceived(raw: unknown, folder: string, received: { name: string; size: number }[]): ProofFile[] | null {
  const names = readNames(raw)
  if (!names || !Array.isArray(raw)) return null
  const files: ProofFile[] = []
  for (const [i, f] of raw.entries()) {
    const path = isRecord(f) && typeof f.path === 'string' ? f.path : ''
    const found = received.find((r) => `${folder}/${r.name}` === path)
    if (!found || found.size <= 0 || found.size > MAX_PROOF_BYTES || extensionOf(path) !== extensionOf(names[i])) return null
    if (files.some((x) => x.path === path)) return null
    files.push({ path, name: names[i], size: found.size })
  }
  return files
}
