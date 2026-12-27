// Score de conformité : une seule règle pour l'auditeur, le client et les rapports.

const WEIGHTS: Record<string, number> = { c: 100, lc: 75, pc: 50, nc: 0 }

/** Poids d'un niveau, ou null s'il ne compte pas (non applicable, non noté). */
export function conformityWeight(level: string | null | undefined): number | null {
  return level && level in WEIGHTS ? WEIGHTS[level] : null
}

/** Moyenne arrondie des niveaux notés, ou null si aucun ne l'est. */
export function conformityScore(levels: (string | null | undefined)[]): number | null {
  const weights = levels.map(conformityWeight).filter((v): v is number => v !== null)
  return weights.length > 0 ? Math.round(weights.reduce((sum, v) => sum + v, 0) / weights.length) : null
}
