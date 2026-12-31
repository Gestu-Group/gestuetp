/** Titres des parties d'un questionnaire, d'après le début du code de chaque question. */
export const SECTION_LABELS: Record<string, string> = {
  GOV: 'Gouvernance SSI',
  MAT: 'Maturité et historique',
  OPS: 'Sécurité opérationnelle',
  INC: 'Incidents et continuité',
  ATT: 'Attentes et contraintes',
  CTX: 'Contexte de l’entité',
  ORG: 'Organisation',
  PER: 'Sécurité physique',
  ACQ: 'Acquisition',
  ACT: 'Actifs',
  FRN: 'Fournisseurs',
  PHY: 'Physique',
  LOG: 'Sécurité logique',
  EXP: 'Exploitation',
  CLM: 'Cloud',
  AUD: 'Audit',
}

export const sectionOf = (code: string): string => code.split('-')[0] ?? code.slice(0, 3)
export const sectionLabel = (code: string): string => SECTION_LABELS[sectionOf(code)] ?? 'Autres questions'
