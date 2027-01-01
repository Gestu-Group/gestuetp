/** Relances par e-mail : qui les reçoit, une seule fois, et rien n'est noté comme envoyé si l'envoi échoue. */
import { type Call, CRON_SECRET, type Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

const cron = (body: Record<string, unknown> = {}): Call => ({ body, headers: { 'x-cron-secret': CRON_SECRET } })
const inDays = (n: number): string => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

const person = { id: 'v', first_name: 'Awa <b>', email: 'awa@example.test', is_active: true, email_preferences: { reminders_enabled: true, unsubscribe_token: 'jeton' } }
const contact = (prefs: Record<string, unknown> = {}): Record<string, unknown> => ({
  client_portal_contacts: { client_org_id: 'ent', users: { ...person, email_preferences: { ...person.email_preferences, ...prefs } } },
})
const request = (dueInDays: number, more: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'r', status: 'pending', due_date: inDays(dueInDays), created_at: `${inDays(-40)}T10:00:00Z`, auditor_decided_at: null,
  evidence_catalog: { name: 'Politique de sauvegarde', control: { code: 'A.8.13' } },
  mission: { name: 'Audit 2026', client_id: 'ent', cabinet_id: 'org', client: { name: 'Client SA' } }, ...more,
})
/** `team` rend visible le contact invité sur la mission. */
const evidence = (req: Record<string, unknown>, more: Partial<Persona> = {}): Partial<Persona> => ({
  team: true, mail: 'ok', tables: { mission_evidence_requests: req, client_mission_access: contact(), feature_flags: null }, ...more,
})
const action = (more: Record<string, unknown> = {}, plan: Record<string, unknown> | null = { reminders: true }, rest: Partial<Persona> = {}): Partial<Persona> => ({
  team: true, mail: 'ok', ...rest, tables: {
    mission_evidence_requests: null, client_mission_access: contact(), feature_flags: null,
    corrective_action_requests: {
      id: 'act', status: 'in_progress', title: 'Fermer les comptes', deadline: inDays(-3), client_target_date: null, response_due_date: inDays(-40),
      mission: { name: 'Audit 2026', client_id: 'ent', cabinet_id: 'org', lead_auditor_id: 'chef', associate_id: 'associe', mission_action_plans: plan }, ...more,
    },
  },
})
const review = (nextReview: number, more: Partial<Persona> = {}): Partial<Persona> => ({
  mail: 'ok',
  tables: {
    assujetti_review_cycles: { id: 'c', organization_id: 'ent', framework_id: 'f', next_review_at: inDays(nextReview), frequency_months: 12 },
    supervision_assignments: { assignee_user_id: 'v', scope_type: 'org', scope_org_id: 'ent', regulator_org_id: 'org' },
    organization_relationships: { actor_org_id: 'org', target_org_id: 'ent' }, users: person,
  },
  ...more,
})
const fn = 'evidence-reminders'
const NONE = '"sent":0'

export const REMINDERS: Scenario[] = [
  { fn, label: 'échéance dépassée de 3 jours', persona: evidence(request(-3)), call: cron(), want: 'fait', text: '"sent":1', stores: `reminder_j3_${inDays(-3)}`, leaves: ['awa@example.test', 'Politique de sauvegarde', 'Awa &lt;b&gt;', '/client/missions/'] },
  { fn, label: 'nouvelle échéance, nouveau rappel', persona: evidence(request(-8)), call: cron(), want: 'fait', stores: `reminder_j7_${inDays(-8)}`, leaves: ['En retard de 8 jours', 'existe pas ?'] },
  { fn, label: 'échéance future', persona: evidence(request(5)), call: cron(), want: 'fait', text: NONE, stays: ['example.test'] },
  { fn, label: "demande renvoyée hier par l'auditeur", persona: evidence(request(-20, { status: 'reissued', auditor_decided_at: `${inDays(-1)}T10:00:00Z` })), call: cron(), want: 'fait', text: NONE, stays: ['example.test'] },
  { fn, label: 'rappel déjà envoyé', persona: evidence(request(-3), { duplicates: ['email_log'] }), call: cron(), want: 'fait', text: NONE, stays: ['example.test'] },
  { fn, label: 'relances refusées par la personne', persona: evidence(request(-3), { tables: { mission_evidence_requests: request(-3), client_mission_access: contact({ reminders_enabled: false }) } }), call: cron(), want: 'fait', text: NONE, stays: ['example.test'] },
  { fn, label: 'messagerie en panne, à réessayer', persona: evidence(request(-3), { mail: 'panne' }), call: cron(), want: 'fait', text: '"failed":1', deletes: 'email_log' },
  { fn, label: "journal d'envoi en panne", persona: evidence(request(-3), { broken: ['email_log'] }), call: cron(), want: 'fait', text: '"failed":1', stays: ['example.test'] },
  { fn, label: 'essai sans envoi', persona: evidence(request(-3), { tables: { mission_evidence_requests: request(-3), client_mission_access: contact(), email_log: null } }), call: cron({ dry_run: true }), want: 'essai', text: '"sent":1', stays: ['example.test'] },
  { fn, label: 'action en retard, client et équipe prévenus sans son contenu', persona: action(), call: cron(), want: 'fait', text: '"sent":1', stores: `action_team_late_${inDays(-3)}`, leaves: ['awa@example.test', 'action en retard', 'onglet=plan-action'], stays: ['Fermer les comptes'] },
  { fn, label: 'personne n’a accès à la mission : seule l’équipe est prévenue', persona: (() => { const p = action(); return { ...p, tables: { ...p.tables, client_mission_access: null, users: { ...person, organization_id: 'ent' } } } })(), call: cron(), want: 'fait', stores: `action_team_late_${inDays(-3)}`, stays: ['example.test', 'action_work_'] },
  { fn, label: 'deuxième semaine de retard', persona: action({ deadline: inDays(-8) }), call: cron(), want: 'fait', stores: `action_work_${inDays(-8)}_late1` },
  { fn, label: 'échéance d’action dans 7 jours', persona: action({ deadline: inDays(7) }), call: cron(), want: 'fait', stores: `action_work_${inDays(7)}_before` },
  { fn, label: 'échéance d’action dans 8 jours', persona: action({ deadline: inDays(8) }), call: cron(), want: 'fait', text: NONE, stays: ['example.test'] },
  { fn, label: 'date acceptée plus tardive', persona: action({ client_target_date: inDays(30) }), call: cron(), want: 'fait', text: NONE, stays: ['example.test'] },
  { fn, label: 'réponse en retard', persona: action({ status: 'open', response_due_date: inDays(-1), deadline: inDays(60) }), call: cron(), want: 'fait', stores: `action_answer_${inDays(-1)}_late0`, leaves: ['réponse en retard'] },
  { fn, label: 'réponse chez l’équipe d’audit', persona: action({ status: 'client_responded' }), call: cron(), want: 'fait', text: NONE, stays: ['example.test'] },
  { fn, label: 'action remise sans suivi', persona: action({ status: 'delivered' }), call: cron(), want: 'fait', text: NONE, stays: ['example.test'] },
  { fn, label: 'rappels coupés sur la mission', persona: action({}, { reminders: false }), call: cron(), want: 'fait', text: NONE, stays: ['example.test'] },
  { fn, label: 'rappel d’action déjà envoyé', persona: action({}, null, { duplicates: ['email_log'] }), call: cron(), want: 'fait', text: NONE, stays: ['example.test'] },
  { fn, label: 'rappel d’action, messagerie en panne', persona: action({}, null, { mail: 'panne' }), call: cron(), want: 'fait', text: '"failed":1', deletes: 'email_log' },
  { fn: 'review-reminders', label: 'échéance dans 5 jours', persona: review(5), call: cron(), want: 'fait', text: '"sent":1', stores: `"review_j7_${inDays(5)}"`, leaves: ['awa@example.test'] },
  { fn: 'review-reminders', label: 'déjà prévenu pour cette échéance', persona: review(5, { duplicates: ['email_log'] }), call: cron(), want: 'fait', text: NONE, stays: ['example.test'] },
  { fn: 'review-reminders', label: 'messagerie en panne, à réessayer', persona: review(5, { mail: 'panne' }), call: cron(), want: 'fait', text: '"failed":1', deletes: 'email_log' },
  { fn: 'review-reminders', label: 'affectations illisibles', persona: review(5, { broken: ['supervision_assignments'] }), call: cron(), want: 'panne', stays: ['example.test'] },
]
