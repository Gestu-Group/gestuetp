/** Travaux : ce qu'une soumission exige, seule ou en lot, et la relance d'un document attendu (migration 00424). */
import type { Call, Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

type Columns = Record<string, unknown> | null
const body = (b: Record<string, unknown>): Call => ({ body: b })
/** Auditeur « u », membre d'une mission en travaux ; son contrôle est un brouillon sans constat. */
const auditor = (assessment: Record<string, unknown>, more: Partial<Persona> = {}, tables: Record<string, Columns> = {}): Partial<Persona> => ({
  team: true, perms: [],
  ...more,
  tables: {
    missions: { status: 'fieldwork', kind: 'audit', lead_auditor_id: 'chef', associate_id: 'z' },
    control_assessments: { status: 'draft', auditor_id: 'u', control_id: 'k', ...assessment },
    assessment_findings: null,
    ...tables,
  },
})
const missing = { evidence: [{ name: 'Procédure', document_ids: [] }] }
const received = { evidence: [{ name: 'Procédure', document_ids: ['d'] }] }
const seen = { reason: 'seen_on_site', details: ' Vue sur le poste. ' }
const outsourced = { na_reason: 'outsourced', na_details: 'Hébergé ailleurs' }
const one = (extra: Record<string, unknown> = {}): Call => body({ assessment_id: 'a', ...extra })
const lot = (extra: Record<string, unknown> = {}): Call => body({ assessment_ids: ['a'], ...extra })
const waiting = (request: Record<string, unknown>): Record<string, Columns> => ({ assessment_waits: { request: { id: 'r', status: 'pending', due_date: '2026-01-10', last_reminder_at: null, ...request } } })
const recall = body({ mission_id: 'm', waiting_assessment_id: 'a' })
const mission = { name: 'Audit', status: 'fieldwork', kind: 'audit', client_id: 'ent', lead_auditor_id: 'chef', associate_id: 'z' }

export const FIELDWORK: Scenario[] = [
  { fn: 'submit-assessment', label: 'rien à signaler, preuves complètes', persona: auditor({ conformity_level: 'c' }, received), call: one(), want: 'fait', stores: '"status":"submitted"', hides: 'aucun écart' },
  { fn: 'submit-assessment', label: 'aucune réponse choisie', persona: auditor({ conformity_level: null }), call: one(), want: 'invalide', text: 'constaté' },
  { fn: 'submit-assessment', label: 'non conforme sans constat', persona: auditor({ conformity_level: 'nc' }), call: one(), want: 'invalide', text: 'constaté' },
  { fn: 'submit-assessment', label: 'preuve manquante sans explication', persona: auditor({ conformity_level: 'c' }, missing), call: one(), want: 'invalide', text: 'preuve attendue' },
  { fn: 'submit-assessment', label: 'preuve manquante, raison inconnue', persona: auditor({ conformity_level: 'c' }, missing), call: one({ missing_evidence: { reason: 'x' } }), want: 'invalide' },
  { fn: 'submit-assessment', label: 'preuve manquante expliquée', persona: auditor({ conformity_level: 'c' }, missing), call: one({ missing_evidence: seen }), want: 'fait', stores: '"evidence_names":["Procédure"]' },
  { fn: 'submit-assessment', label: 'preuves illisibles', persona: auditor({ conformity_level: 'c' }, { broken: ['assessment_evidence'] }), call: one(), want: 'panne' },
  { fn: 'submit-assessment', label: 'non applicable sans motif', persona: auditor({ conformity_level: 'na', na_reason: null, na_details: null }), call: one(), want: 'invalide', text: 'applique pas' },
  { fn: 'submit-assessment', label: 'non applicable sans précision', persona: auditor({ conformity_level: 'na', na_reason: 'outsourced', na_details: ' ' }), call: one(), want: 'invalide' },
  { fn: 'submit-assessment', label: 'non applicable avec son motif', persona: auditor({ conformity_level: 'na', ...outsourced }, missing), call: one(), want: 'fait', stores: '"na_reason":"outsourced"' },
  { fn: 'submit-assessment', label: 'correction expliquée au relecteur', persona: auditor({ status: 'rejected', conformity_level: 'c' }), call: one({ correction_note: 'Preuve ajoutée' }), want: 'fait', stores: '"comment":"Preuve ajoutée"' },
  { fn: 'submit-assessments-bulk', label: 'lot sans rien à signaler', persona: auditor({}, received), call: lot(), want: 'fait', text: '"submitted_count":1', hides: 'aucun écart' },
  { fn: 'submit-assessments-bulk', label: 'lot, preuve manquante sans explication', persona: auditor({}, missing), call: lot(), want: 'fait', text: '"submitted_count":0' },
  { fn: 'submit-assessments-bulk', label: 'lot, preuve manquante expliquée', persona: auditor({}, missing), call: lot({ missing_evidence: { a: seen } }), want: 'fait', text: '"submitted_count":1', stores: '"reason":"seen_on_site"' },
  { fn: 'submit-assessments-bulk', label: 'lot, contrôle à examiner en premier', persona: auditor({}, received, { mission_risk_controls: { control_id: 'k', risk: { mission_id: 'm' } } }), call: lot(), want: 'fait', text: '"submitted_count":0' },
  { fn: 'submit-assessments-bulk', label: 'lot non applicable sans motif', persona: auditor({}), call: lot({ conformity_level: 'na' }), want: 'invalide' },
  { fn: 'submit-assessments-bulk', label: 'lot non applicable, motif commun', persona: auditor({}, missing), call: lot({ conformity_level: 'na', ...outsourced }), want: 'fait', text: '"submitted_count":1', stores: '"na_details":"Hébergé ailleurs"' },
  { fn: 'submit-assessments-bulk', label: 'lot, risques illisibles', persona: auditor({}, { broken: ['mission_risk_controls'] }), call: lot(), want: 'panne' },
  { fn: 'remind-client', label: 'document attendu, par son auditeur', persona: auditor({}, { mail: 'ok' }, { missions: mission, ...waiting({}) }), call: recall, want: 'fait', text: '"count":1', stores: 'last_reminder_at' },
  { fn: 'remind-client', label: 'document attendu, membre sans ce contrôle', persona: auditor({ auditor_id: 'x' }, {}, { missions: mission, ...waiting({}) }), call: recall, want: 'refusé' },
  { fn: 'remind-client', label: 'document déjà rappelé aujourd’hui', persona: auditor({}, {}, { missions: mission, ...waiting({ last_reminder_at: new Date().toISOString() }) }), call: recall, want: 'conflit' },
  { fn: 'remind-client', label: 'document déjà reçu', persona: auditor({}, {}, { missions: mission, ...waiting({ status: 'uploaded' }) }), call: recall, want: 'conflit' },
]
