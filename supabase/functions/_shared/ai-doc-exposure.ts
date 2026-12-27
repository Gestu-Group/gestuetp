// Contrôle d'un document AVANT chaque envoi à l'IA (RFC 0012).
// Le contrôle fait au dépôt ne suffit pas : un document bloqué peut être repris par une autre
// analyse, et l'accord du client peut avoir été retiré depuis. Pur, sans réseau.

/** Pourquoi un document ne part pas. « unavailable » : autorisé, mais pas prêt côté IA. */
export type DocExclusion = 'blocked' | 'consent_required' | 'not_checked' | 'unavailable'

export interface DocExposure {
  ai_sensitivity?: string | null
  ai_secret_count?: number | null
}

export interface ExcludedDocument {
  file_name: string
  reason: DocExclusion
}

/** Motif de refus, ou null si le document peut partir. Tout état inconnu est refusé. */
export function docExclusion(doc: DocExposure, hasConsent: boolean): DocExclusion | null {
  if ((doc.ai_secret_count ?? 0) > 0) return 'blocked'
  switch (doc.ai_sensitivity) {
    case 'faible':
    case 'moyenne': // version masquée au téléversement
      return null
    case 'elevee':
    case 'non_inspecte':
      return hasConsent ? null : 'consent_required'
    default:
      return 'not_checked'
  }
}
