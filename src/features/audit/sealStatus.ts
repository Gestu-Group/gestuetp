export interface AuditSeal { sealed_at: string; intact: boolean }
export type SealTone = 'ok' | 'pending' | 'late' | 'broken'

const LATE_MS = 48 * 60 * 60 * 1000

/** Message affiché pour le dernier sceau quotidien du journal de l'organisation. */
export function sealStatus(seal: AuditSeal | null, now: Date): { tone: SealTone; text: string } {
  if (!seal) return { tone: 'pending', text: 'Journal pas encore scellé : le scellement a lieu chaque nuit.' }
  const at = new Date(seal.sealed_at)
  const date = at.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
  if (!seal.intact) {
    return { tone: 'broken', text: `Anomalie : le journal ne correspond plus à son sceau (dernier contrôle le ${date}). Contactez le support.` }
  }
  if (now.getTime() - at.getTime() > LATE_MS) {
    return { tone: 'late', text: `Dernier sceau posé le ${date}, journal intact. Le scellement quotidien a du retard.` }
  }
  return { tone: 'ok', text: `Journal scellé le ${date}, intact.` }
}
