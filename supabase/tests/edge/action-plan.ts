/** Plan d'action : contenu d'une réponse, qui décide, et qui est prévenu. */
import type { Call, Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

const contact = { client_portal_contacts: { client_org_id: 'ent', users: { id: 'v', first_name: 'Awa <b>', email: 'awa@example.test', is_active: true } } }
const car = { id: 'x', code: 'CAR-003', deadline: '2098-06-30', description: 'Constat interne' }
const client: Partial<Persona> = { role: 'client', team: true, row: { lead_auditor_id: 'chef', associate_id: 'associe' }, tables: { corrective_action_requests: car } }
const answer = (more: Record<string, unknown> = {}): Call => ({ body: { car_id: 'x', action: 'Tester la restauration', target_date: '2098-05-31', ...more } })

const lead: Partial<Persona> = {
  team: true, perms: ['*'], mail: 'ok', row: { name: 'Audit 2026' }, tables: { corrective_action_requests: car, client_mission_access: contact },
}
const decide = (action: string, comment?: string): Call => ({ body: { car_id: 'x', action, comment } })
const generate = (more: Record<string, unknown> = {}): Call => ({ body: { mission_id: 'm', ...more } })
const findings: Partial<Persona> = {
  ...lead, tables: { ...lead.tables, corrective_action_requests: { ...car, finding_id: 'autre' }, assessment_findings: { id: 'f1', assessment_id: 'x', classification: 'minor_nc', description: 'Constat interne', proposed_deadline: '2098-01-01', systemic_group_id: null } },
}

export const ACTION_PLAN: Scenario[] = [
  { fn: 'respond-car', label: 'réponse complète, équipe prévenue', persona: client, call: answer(), want: 'fait', stores: '"user_id":"associe"' },
  { fn: 'respond-car', label: 'la notification mène à l’action', persona: client, call: answer(), want: 'fait', stores: '"action_id":"x"' },
  { fn: 'respond-car', label: 'inscrite dans la piste d’audit', persona: client, call: answer(), want: 'fait', stores: '"action":"action_plan.responded"' },
  { fn: 'verify-car', label: 'inscrite dans la piste d’audit', persona: lead, call: decide('accept'), want: 'fait', stores: '"action":"action_plan.accepted"' },
  { fn: 'verify-car', label: 'version lue transmise', persona: lead, call: { body: { car_id: 'x', action: 'accept', seen_at: '2026-12-28T10:00:00.123456+00:00' } }, want: 'fait', stores: '"p_seen":"2026-12-28T10:00:00.123456+00:00"' },
  { fn: 'respond-car', label: 'sans action décrite', persona: client, call: answer({ action: '  ' }), want: 'invalide' },
  { fn: 'respond-car', label: 'sans date', persona: client, call: answer({ target_date: '' }), want: 'invalide' },
  { fn: 'respond-car', label: 'date qui n’existe pas', persona: client, call: answer({ target_date: '2098-02-31' }), want: 'invalide' },
  { fn: 'respond-car', label: 'date passée', persona: client, call: answer({ target_date: '2020-01-01' }), want: 'invalide' },
  { fn: 'respond-car', label: 'date tardive sans motif', persona: client, call: answer({ target_date: '2098-07-01' }), want: 'invalide' },
  { fn: 'respond-car', label: 'date tardive avec motif', persona: client, call: answer({ target_date: '2098-07-01', delay_reason: 'Serveur livré en juin' }), want: 'fait', stores: '"p_delay":"Serveur livré en juin"' },
  { fn: 'respond-car', label: 'motif inutile, non conservé', persona: client, call: answer({ delay_reason: 'Rien' }), want: 'fait', stores: '"p_delay":null' },
  { fn: 'respond-car', label: 'texte trop long', persona: client, call: answer({ action: 'x'.repeat(2001) }), want: 'invalide' },
  { fn: 'respond-car', label: 'responsable d’une autre organisation', persona: { ...client, tables: { ...client.tables, client_portal_contacts: null } }, call: answer({ responsible_id: 'z' }), want: 'invalide' },
  { fn: 'respond-car', label: 'déjà envoyée par une autre personne', persona: { ...client, changed: true }, call: answer(), want: 'conflit' },
  { fn: 'respond-car', label: 'action saisie par le régulateur, sans mission', persona: { ...client, tables: { corrective_action_requests: { ...car, mission_id: null } } }, call: answer(), want: 'refusé' },
  { fn: 'respond-car', label: 'action illisible', persona: { ...client, broken: ['corrective_action_requests'] }, call: answer(), want: 'panne' },
  { fn: 'verify-car', label: 'précision demandée, contact prévenu sans le constat', persona: lead, call: decide('request_precision', 'Quels contrats ?'), want: 'fait', stores: 'Quels contrats ?', leaves: ['awa@example.test', 'Awa &lt;b&gt;', 'onglet=plan-action'], stays: ['Constat interne', 'Quels contrats'] },
  { fn: 'verify-car', label: 'précision sans texte', persona: lead, call: decide('request_precision', ' '), want: 'invalide' },
  { fn: 'verify-car', label: 'décision inconnue', persona: lead, call: decide('toString'), want: 'invalide' },
  { fn: 'verify-car', label: 'membre de la mission, ni chef ni associé', persona: { ...lead, row: { lead_auditor_id: 'autre', associate_id: 'autre' } }, call: decide('accept'), want: 'refusé' },
  { fn: 'verify-car', label: 'déjà traitée', persona: { ...lead, changed: true }, call: decide('accept'), want: 'conflit' },
  { fn: 'verify-car', label: 'messagerie en panne : décision conservée', persona: { ...lead, mail: 'panne' }, call: decide('accept'), want: 'fait', deletes: 'email_log' },
  { fn: 'generate-action-plan', label: 'contacts prévenus sans le constat', persona: findings, call: generate(), want: 'fait', stores: '"type":"car"', leaves: ['awa@example.test', 'onglet=plan-action'], stays: ['Constat interne'] },
  { fn: 'generate-action-plan', label: 'date limite de réponse enregistrée', persona: findings, call: generate({ response_days: 30 }), want: 'fait', stores: `"response_due_date":"${new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)}"` },
  { fn: 'generate-action-plan', label: 'délai de réponse hors limites', persona: findings, call: generate({ response_days: 0 }), want: 'invalide' },
]
