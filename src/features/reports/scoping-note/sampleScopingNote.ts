import type { ScopingNoteContent } from '../../../types/database.types'

/** Contenu fictif pour l'aperçu de l'éditeur de modèles. */
export const SAMPLE_SCOPING_NOTE: Omit<ScopingNoteContent, 'template'> = {
  mission: 'Audit de sécurité, exercice 2026', reference: 'EXEMPLE', cabinet: 'Cabinet d’audit', client: 'Société Exemple', framework: 'ISO 27001 2022',
  start_date: '2026-03-02', end_date: '2026-05-15', reason: 'management_request',
  objectives: 'Vérifier que la sécurité des systèmes comptables répond à ISO 27001.', criteria: 'ISO 27001, version 2022.',
  entities: ['Société Exemple'], sites: ['Siège de Dakar'], systems: ['Comptabilité', 'Messagerie'], period_start: '2025-01-01', period_end: '2025-12-31',
  out_of_scope: 'La paie, confiée à un prestataire.', commitments: 'Fournir les documents demandés.\nDésigner un interlocuteur.', follow_up: true, limits: 'Cet audit ne délivre pas de certificat.',
  lead_label: 'Chef de mission', associate_label: 'Associé',
  domains: [{ code: 'A.5', name: 'Mesures organisationnelles', total: 37, included: 37 }, { code: 'A.8', name: 'Mesures techniques', total: 34, included: 33 }],
  exclusions: [{ code: 'A.8.30', name: 'Développement externalisé', reason: 'Sans objet pour cette organisation' }],
  team: [{ name: 'Fatou Exemple', job: 'Auditrice principale', role: 'lead_auditor' }, { name: 'Moussa Exemple', job: null, role: 'associate' }],
  contacts: [{ name: 'Awa Exemple', job: 'Responsable informatique' }],
}
