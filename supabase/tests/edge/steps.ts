/** Étapes d'une mission : qui agit quand, et rien n'est écrit si une lecture échoue. */
import type { Call, Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

type Columns = Record<string, unknown> | null
const body = (b: Record<string, unknown>): Call => ({ body: b })
const approve = body({ assessment_id: 'a', decision: 'approved' })
/** Contrôle retenu au cadrage. */
const inScope = (p: Partial<Persona>): Partial<Persona> => ({ ...p, tables: { ...p.tables, mission_exclusions: null } })
const assign = body({ mission_id: 'm', assignments: [{ control_id: 'k', auditor_id: 'v' }] })
const escalate = body({ evidence_request_id: 'e', action: 'escalate' })

/** L'appelant est « u ». Par défaut chef de mission ; `lead` et `associate` changent son rôle. */
const at = (mission: Record<string, unknown>, assessment?: Columns, more: Partial<Persona> = {}): Partial<Persona> => ({
  team: true, perms: ['*'],
  tables: { missions: { kind: 'audit', ...mission }, ...(assessment === undefined ? {} : { control_assessments: assessment }) },
  ...more,
})
const returns = (...list: [string, string][]): Call => body({ mission_id: 'm', returns: list.map(([assessment_id, comment]) => ({ assessment_id, comment })) })
const agree = (agreement: string, more: Record<string, unknown> = {}): Call => body({ mission_id: 'm', agreement, ...more })
const asAssociate = { lead_auditor_id: 'chef', associate_id: 'u' }
const declined = (mission: string): Partial<Persona> => ({
  row: { status: 'declined_by_client', mission: { id: 'm', cabinet_id: 'org', lead_auditor_id: 'u', associate_id: 'autre', status: mission } },
})

export const STEPS: Scenario[] = [
  // Revue d'un contrôle
  { fn: 'review-assessment', label: "l'associé approuve pendant les travaux", persona: at({ ...asAssociate, status: 'fieldwork' }, { status: 'in_review', auditor_id: 'x' }), call: approve, want: 'fait', text: '"new_status":"approved"' },
  { fn: 'review-assessment', label: 'mission clôturée', persona: at({ status: 'closure' }, { status: 'submitted', auditor_id: 'x' }), call: approve, want: 'conflit' },
  { fn: 'review-assessment', label: "contrôle rouvert, relu par le chef, passe à l'associé", persona: at({ status: 'client_review', associate_id: 'z' }, { status: 'submitted', auditor_id: 'x' }), call: approve, want: 'fait', text: '"new_status":"in_review"' },
  { fn: 'review-assessment', label: "contrôle rouvert, relu par l'associé, de nouveau approuvé", persona: at({ ...asAssociate, status: 'client_review' }, { status: 'in_review', auditor_id: 'chef' }), call: approve, want: 'fait', text: '"new_status":"approved"' },
  // Soumission
  { fn: 'submit-assessment', label: "le chef pendant les travaux passe à l'associé", persona: at({ status: 'fieldwork' }, { status: 'draft', conformity_level: 'c' }), call: approve, want: 'fait', stores: '"status":"in_review"' },
  { fn: 'submit-assessment', label: "contrôle rouvert, corrigé par le chef, passe à l'associé", persona: at({ status: 'client_review' }, { status: 'draft', conformity_level: 'c' }), call: approve, want: 'fait', stores: '"status":"in_review"' },
  { fn: 'submit-assessment', label: 'mission clôturée', persona: at({ status: 'closure' }, { status: 'draft', conformity_level: 'c' }), call: approve, want: 'conflit' },
  { fn: 'submit-assessment', label: 'constats illisibles', persona: at({ status: 'fieldwork' }, { status: 'draft', conformity_level: 'na' }, { broken: ['assessment_findings'] }), call: approve, want: 'panne' },
  { fn: 'submit-assessment', label: 'auteur retiré de l\'équipe', persona: { ...at({}, {}), team: false, tables: { missions: { status: 'fieldwork', kind: 'audit', lead_auditor_id: 'chef', associate_id: 'z' }, control_assessments: { status: 'draft', conformity_level: 'c', auditor_id: 'u' }, mission_members: null } }, call: approve, want: 'refusé', text: 'équipe' },
  { fn: 'submit-assessments-bulk', label: 'auteur retiré de l\'équipe', persona: { ...at({}, {}), team: false, tables: { missions: { status: 'fieldwork', kind: 'audit', lead_auditor_id: 'chef', associate_id: 'z' }, control_assessments: { status: 'draft', auditor_id: 'u' }, assessment_findings: null, mission_members: null } }, call: body({ assessment_ids: ['a'] }), want: 'retenu', text: 'plus partie' },
  { fn: 'submit-assessments-bulk', label: 'constats illisibles', persona: at({ status: 'fieldwork' }, { status: 'draft' }, { broken: ['assessment_findings'] }), call: body({ assessment_ids: ['a'] }), want: 'panne' },
  { fn: 'submit-assessments-bulk', label: 'mission clôturée', persona: { ...at({ status: 'closure' }, { status: 'draft' }), tables: { missions: { status: 'closure' }, control_assessments: { status: 'draft' }, assessment_findings: null } }, call: body({ assessment_ids: ['m'] }), want: 'fait', text: 'clôturée' },
  { fn: 'submit-assessment', label: 'soumettre ne termine pas le cadrage', persona: at({ status: 'scoping' }, { status: 'draft', conformity_level: 'c' }), call: approve, want: 'conflit' },
  { fn: 'review-assessment', label: 'relire ne termine pas le cadrage', persona: at({ status: 'scoping' }, { status: 'submitted', auditor_id: 'x' }), call: approve, want: 'conflit' },
  { fn: 'launch-questionnaire', label: 'mission clôturée', persona: at({ status: 'closure' }, null), call: body({ mission_id: 'm', template_id: 't', due_date: '2099-01-01' }), want: 'conflit' },
  // Affectation
  { fn: 'assign-controls', label: 'mission clôturée', persona: inScope(at({ status: 'closure', framework_id: 'f' }, { status: 'approved', control_id: 'k' })), call: assign, want: 'conflit' },
  { fn: 'assign-controls', label: 'contrôle déjà approuvé', persona: inScope(at({ status: 'fieldwork' }, { status: 'approved', control_id: 'k', auditor_id: 'x' })), call: assign, want: 'conflit' },
  { fn: 'assign-controls', label: 'nouveau contrôle une fois les résultats transmis', persona: inScope(at({ status: 'client_review' }, null)), call: assign, want: 'conflit' },
  { fn: 'assign-controls', label: 'brouillon confié à un collègue', persona: inScope(at({ status: 'fieldwork' }, { status: 'draft', control_id: 'k', auditor_id: 'x' })), call: assign, want: 'fait', stores: '{"auditor_id":"v"}' },
  { fn: 'assign-controls', label: 'affecter ne termine pas le cadrage', persona: inScope(at({ status: 'scoping' }, null)), call: assign, want: 'fait', hides: '"status":"planning"' },
  { fn: 'assign-controls', label: 'évaluations illisibles', persona: inScope(at({ status: 'fieldwork' }, {}, { broken: ['control_assessments'] })), call: assign, want: 'panne' },
  { fn: 'assign-controls', label: 'contrôle exclu au cadrage', persona: at({ status: 'planning' }, null), call: assign, want: 'conflit', text: 'exclu' },
  { fn: 'assign-controls', label: 'auditeur hors de l\'équipe', persona: { ...inScope(at({ status: 'planning' }, null)), tables: { missions: { kind: 'audit', status: 'planning' }, mission_members: null } }, call: assign, want: 'conflit', text: 'équipe' },
  { fn: 'assign-controls', label: 'membre sans responsabilité sur la mission', persona: inScope(at({ status: 'planning', lead_auditor_id: 'chef', associate_id: 'z' }, null)), call: assign, want: 'refusé' },
  { fn: 'assign-controls', label: 'responsable passé dans un autre cabinet', persona: inScope(at({ status: 'planning', cabinet_id: 'ailleurs', framework_id: 'f' }, null)), call: assign, want: 'refusé', text: 'votre cabinet' },
  // Envoi au client
  { fn: 'send-to-client-review', label: 'après la revue interne', persona: at({ status: 'internal_review' }, { status: 'approved' }), call: body({ mission_id: 'm' }), want: 'fait', stores: '"p_mission":"m"' },
  { fn: 'send-to-client-review', label: 'pendant les travaux', persona: at({ status: 'fieldwork' }, { status: 'approved' }), call: body({ mission_id: 'm' }), want: 'conflit' },
  { fn: 'send-to-client-review', label: 'contrôle non approuvé', persona: at({ status: 'internal_review' }, { status: 'submitted' }), call: body({ mission_id: 'm' }), want: 'conflit' },
  // Clôture d'un cycle
  { fn: 'close-cycle', label: 'évaluations illisibles', persona: { team: true, perms: ['*'], broken: ['control_assessments'] }, call: body({ cycle_id: 'c' }), want: 'panne' },
  // Preuve refusée transformée en constat
  { fn: 'respond-evidence-decline', label: 'constat sur un contrôle en revue', persona: { ...at({}, { status: 'in_review' }), ...declined('fieldwork') }, call: escalate, want: 'conflit' },
  { fn: 'respond-evidence-decline', label: 'constat sur un brouillon', persona: { ...at({}, { status: 'draft' }), ...declined('fieldwork') }, call: escalate, want: 'fait', stores: 'escalated_to_finding' },
  { fn: 'respond-evidence-decline', label: 'constat après la clôture', persona: { ...at({}, { status: 'draft' }), ...declined('closure') }, call: escalate, want: 'conflit' },
  { fn: 'respond-evidence-decline', label: 'évaluation illisible', persona: { ...at({}, { status: 'draft' }), ...declined('fieldwork'), broken: ['control_assessments'] }, call: escalate, want: 'panne' },
  // Entités d'un groupe
  { fn: 'manage-entity', label: 'droits illisibles', persona: { broken: ['user_platform_roles'] }, call: body({ action: 'update', entity_id: 'ent', name: 'n' }), want: 'refusé' },
  { fn: 'manage-entity', label: 'rattachement impossible, signalé', persona: { perms: ['*'], broken: ['organization_relationships'] }, call: body({ action: 'update', entity_id: 'ent', parent_org_id: 'org' }), want: 'retenu', text: 'rattacher' },
  // Revue interne : relecture de l'associé, renvoi de contrôles précis, accord
  { fn: 'review-assessment', label: 'conforme sans risque : le chef de mission suffit', persona: at({ status: 'internal_review' }, { status: 'submitted', auditor_id: 'x' }, { changed: true }), call: approve, want: 'fait', text: '"new_status":"approved"' },
  { fn: 'review-assessment', label: 'relecture de l\'associé illisible', persona: at({ status: 'internal_review' }, { status: 'submitted', auditor_id: 'x' }, { broken: ['needs_associate_review'] }), call: approve, want: 'panne' },
  { fn: 'return-to-fieldwork', label: 'un motif par contrôle', persona: at({ status: 'internal_review' }), call: returns(['a', ' Revoir '], ['b', 'Ajouter la preuve']), want: 'fait', stores: '"comment":"Revoir"' },
  { fn: 'return-to-fieldwork', label: 'sans motif', persona: at({ status: 'internal_review' }), call: returns(['a', 'Revoir'], ['b', ' ']), want: 'invalide' },
  { fn: 'return-to-fieldwork', label: 'ancien écran, toute la mission', persona: at({ status: 'internal_review' }), call: body({ mission_id: 'm', reason: 'Revoir' }), want: 'invalide', text: 'rechargez' },
  { fn: 'return-to-fieldwork', label: 'contrôle déjà renvoyé', persona: at({ status: 'internal_review' }, undefined, { changed: true }), call: returns(['a', 'Revoir']), want: 'conflit' },
  { fn: 'return-to-fieldwork', label: 'simple membre de l\'équipe', persona: at({ lead_auditor_id: 'chef', associate_id: 'z' }), call: returns(['a', 'Revoir']), want: 'refusé' },
  { fn: 'review-assessment', label: 'accord demandé, associé prévenu', persona: at({ status: 'internal_review', associate_id: 'z' }), call: agree('request'), want: 'fait', stores: '"user_id":"z"' },
  { fn: 'review-assessment', label: 'accord demandé par l\'associé', persona: at(asAssociate), call: agree('request'), want: 'refusé' },
  { fn: 'review-assessment', label: 'accord donné, chef de mission prévenu', persona: at(asAssociate), call: agree('give', { controls: 48, score: 64, comment: 'Bon travail' }), want: 'fait', stores: '"user_id":"chef"' },
  { fn: 'review-assessment', label: 'accord donné par le chef de mission', persona: at({ status: 'internal_review', associate_id: 'z' }), call: agree('give', { controls: 48, score: 64 }), want: 'refusé', text: 'associé' },
  { fn: 'review-assessment', label: 'accord sur des résultats qui ont changé', persona: at(asAssociate, undefined, { changed: true }), call: agree('give', { controls: 48, score: 64 }), want: 'conflit' },
  { fn: 'review-assessment', label: 'accord sans dire ce qui a été lu', persona: at(asAssociate), call: agree('give'), want: 'invalide' },
  { fn: 'send-to-client-review', label: 'sans l\'accord de l\'associé', persona: at({ status: 'internal_review' }, { status: 'approved' }, { blocker: 'agreement' }), call: body({ mission_id: 'm' }), want: 'conflit', text: 'accord', stays: ['example.test'] },
]
