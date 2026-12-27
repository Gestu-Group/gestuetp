/** Étapes d'une mission : qui agit quand, et rien n'est écrit si une lecture échoue. */
import type { Call, Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

type Columns = Record<string, unknown> | null
const body = (b: Record<string, unknown>): Call => ({ body: b })
const approve = body({ assessment_id: 'a', decision: 'approved' })
const assign = body({ mission_id: 'm', assignments: [{ control_id: 'k', auditor_id: 'v' }] })
const escalate = body({ evidence_request_id: 'e', action: 'escalate' })

/** L'appelant est « u ». Par défaut chef de mission ; `lead` et `associate` changent son rôle. */
const at = (mission: Record<string, unknown>, assessment?: Columns, more: Partial<Persona> = {}): Partial<Persona> => ({
  team: true, perms: ['*'],
  tables: { missions: { kind: 'audit', ...mission }, ...(assessment === undefined ? {} : { control_assessments: assessment }) },
  ...more,
})
const asAssociate = { lead_auditor_id: 'chef', associate_id: 'u' }
const declined = (mission: string): Partial<Persona> => ({
  row: { status: 'declined_by_client', mission: { id: 'm', cabinet_id: 'org', lead_auditor_id: 'u', associate_id: 'autre', status: mission } },
})

export const STEPS: Scenario[] = [
  // Revue d'un contrôle
  { fn: 'review-assessment', label: "l'associé approuve pendant les travaux", persona: at({ ...asAssociate, status: 'fieldwork' }, { status: 'in_review', auditor_id: 'x' }), call: approve, want: 'fait', text: '"new_status":"approved"' },
  { fn: 'review-assessment', label: "l'associé à la place du client", persona: at({ ...asAssociate, status: 'client_review' }, { status: 'in_review', auditor_id: 'x' }), call: approve, want: 'conflit' },
  { fn: 'review-assessment', label: 'mission clôturée', persona: at({ status: 'closure' }, { status: 'submitted', auditor_id: 'x' }), call: approve, want: 'conflit' },
  { fn: 'review-assessment', label: 'contrôle corrigé, relu par le chef, repart chez le client', persona: at({ status: 'client_review', associate_id: null }, { status: 'submitted', auditor_id: 'x' }), call: approve, want: 'fait', text: '"new_status":"in_review"' },
  { fn: 'review-assessment', label: "contrôle corrigé par le chef, relu par l'associé, repart chez le client", persona: at({ ...asAssociate, status: 'client_review' }, { status: 'submitted', auditor_id: 'chef' }), call: approve, want: 'fait', text: '"new_status":"in_review"' },
  // Soumission
  { fn: 'submit-assessment', label: "le chef pendant les travaux passe à l'associé", persona: at({ status: 'fieldwork' }, { status: 'draft', conformity_level: 'c' }), call: approve, want: 'fait', stores: '"status":"in_review"' },
  { fn: 'submit-assessment', label: 'le chef pendant la validation client est relu avant le client', persona: at({ status: 'client_review' }, { status: 'draft', conformity_level: 'c' }), call: approve, want: 'fait', stores: '"status":"submitted"' },
  { fn: 'submit-assessment', label: 'mission clôturée', persona: at({ status: 'closure' }, { status: 'draft', conformity_level: 'c' }), call: approve, want: 'conflit' },
  { fn: 'submit-assessment', label: 'constats illisibles', persona: at({ status: 'fieldwork' }, { status: 'draft', conformity_level: 'na' }, { broken: ['assessment_findings'] }), call: approve, want: 'panne' },
  { fn: 'submit-assessments-bulk', label: 'constats illisibles', persona: at({ status: 'fieldwork' }, { status: 'draft' }, { broken: ['assessment_findings'] }), call: body({ assessment_ids: ['a'] }), want: 'panne' },
  { fn: 'submit-assessments-bulk', label: 'mission clôturée', persona: { ...at({ status: 'closure' }, { status: 'draft' }), tables: { missions: { status: 'closure' }, control_assessments: { status: 'draft' }, assessment_findings: null } }, call: body({ assessment_ids: ['m'] }), want: 'fait', text: 'clôturée' },
  // Affectation
  { fn: 'assign-controls', label: 'mission clôturée', persona: at({ status: 'closure', framework_id: 'f' }, { status: 'approved', control_id: 'k' }), call: assign, want: 'conflit' },
  { fn: 'assign-controls', label: 'contrôle déjà approuvé', persona: at({ status: 'fieldwork' }, { status: 'approved', control_id: 'k', auditor_id: 'x' }), call: assign, want: 'conflit' },
  { fn: 'assign-controls', label: 'nouveau contrôle pendant la validation client', persona: at({ status: 'client_review' }, null), call: assign, want: 'conflit' },
  { fn: 'assign-controls', label: 'brouillon confié à un collègue', persona: at({ status: 'fieldwork' }, { status: 'draft', control_id: 'k', auditor_id: 'x' }), call: assign, want: 'fait', stores: '{"auditor_id":"v"}' },
  { fn: 'assign-controls', label: 'évaluations illisibles', persona: at({ status: 'fieldwork' }, {}, { broken: ['control_assessments'] }), call: assign, want: 'panne' },
  // Envoi au client
  { fn: 'send-to-client-review', label: 'après la revue interne', persona: at({ status: 'internal_review' }, { status: 'approved' }), call: body({ mission_id: 'm' }), want: 'fait', stores: '"status":"client_review"' },
  { fn: 'send-to-client-review', label: 'pendant les travaux', persona: at({ status: 'fieldwork' }, { status: 'approved' }), call: body({ mission_id: 'm' }), want: 'conflit' },
  { fn: 'send-to-client-review', label: 'contrôle non approuvé', persona: at({ status: 'internal_review' }, { status: 'submitted' }), call: body({ mission_id: 'm' }), want: 'conflit' },
  // Décision du client, clôture
  { fn: 'client-review-assessment', label: 'trace impossible : le contrôle attend de nouveau le client', persona: { role: 'client', team: true, row: { status: 'client_review' }, tables: { control_assessments: { status: 'in_review' } }, broken: ['assessment_validations'] }, call: approve, want: 'retenu', text: 'Erreur lors de la validation', stores: '{"status":"in_review"}' },
  { fn: 'close-mission', label: 'évaluations illisibles', persona: at({ status: 'client_review' }, {}, { broken: ['control_assessments'] }), call: body({ mission_id: 'm' }), want: 'panne' },
  { fn: 'close-cycle', label: 'évaluations illisibles', persona: { team: true, perms: ['*'], broken: ['control_assessments'] }, call: body({ cycle_id: 'c' }), want: 'panne' },
  // Preuve refusée transformée en constat
  { fn: 'respond-evidence-decline', label: 'constat sur un contrôle en revue', persona: { ...at({}, { status: 'in_review' }), ...declined('fieldwork') }, call: escalate, want: 'conflit' },
  { fn: 'respond-evidence-decline', label: 'constat sur un brouillon', persona: { ...at({}, { status: 'draft' }), ...declined('fieldwork') }, call: escalate, want: 'fait', stores: 'escalated_to_finding' },
  { fn: 'respond-evidence-decline', label: 'constat après la clôture', persona: { ...at({}, { status: 'draft' }), ...declined('closure') }, call: escalate, want: 'conflit' },
  { fn: 'respond-evidence-decline', label: 'évaluation illisible', persona: { ...at({}, { status: 'draft' }), ...declined('fieldwork'), broken: ['control_assessments'] }, call: escalate, want: 'panne' },
  // Entités d'un groupe
  { fn: 'manage-entity', label: 'droits illisibles', persona: { broken: ['user_platform_roles'] }, call: body({ action: 'update', entity_id: 'ent', name: 'n' }), want: 'refusé' },
  { fn: 'manage-entity', label: 'rattachement impossible, signalé', persona: { perms: ['*'], broken: ['organization_relationships'] }, call: body({ action: 'update', entity_id: 'ent', parent_org_id: 'org' }), want: 'retenu', text: 'rattacher' },
]
