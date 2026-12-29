/** Validation client : qui est prévenu, et pas d'envoi si personne ne peut répondre. */
import type { Call, Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

const send: Call = { body: { mission_id: 'm' } }
const approve: Call = { body: { assessment_id: 'a', decision: 'approved' } }
const contest: Call = { body: { assessment_id: 'a', decision: 'rejected', comment: 'Preuve oubliée' } }

const approver = { client_portal_contacts: { client_org_id: 'ent', users: { id: 'v', first_name: 'Awa <b>', email: 'awa@example.test', is_active: true } } }
/** L'appelant est chef de mission. */
const lead = (mission: Record<string, unknown>, assessment: Record<string, unknown>, access: Record<string, unknown> | null = approver, more: Partial<Persona> = {}): Partial<Persona> => ({
  team: true, perms: ['*'], mail: 'ok',
  tables: { missions: { kind: 'audit', name: 'Audit 2026', ...mission }, control_assessments: assessment, client_mission_access: access, feature_flags: null },
  ...more,
})
const ready = { status: 'internal_review' }
const approved = { status: 'approved' }
const corrected = { status: 'submitted', auditor_id: 'x', observations: 'Note interne' }
const withClient = { status: 'client_review', associate_id: null }
const client: Partial<Persona> = {
  role: 'client', team: true,
  row: { status: 'client_review', lead_auditor_id: 'chef' }, tables: { control_assessments: { status: 'in_review', auditor_id: 'auditeur', control: { code: 'A.8.13' } } },
}

const reserve = (comment: string): Call => ({ body: { assessment_id: 'a', decision: 'approved', with_reserve: true, comment } })
const group = (n: number): Call => ({ body: { mission_id: 'm', assessment_ids: Array.from({ length: n }, (_, i) => `a${i}`) } })
/** Auditeur du contrôle, qui le soumet de nouveau. */
const author: Partial<Persona> = {
  team: true, row: { status: 'client_review', associate_id: null }, tables: { control_assessments: { status: 'draft', conformity_level: 'na' }, assessment_findings: null },
}

export const CLIENT_REVIEW: Scenario[] = [
  { fn: 'send-to-client-review', label: 'approbateur prévenu par e-mail', persona: lead(ready, approved), call: send, want: 'fait', stores: '"type":"client_review"', leaves: ['awa@example.test', 'Un résultat à valider', 'Awa &lt;b&gt;', '/client/missions/'] },
  { fn: 'send-to-client-review', label: 'aucun approbateur', persona: lead(ready, approved, null), call: send, want: 'conflit', stays: ['example.test'] },
  { fn: 'send-to-client-review', label: 'aucun approbateur, démonstration', persona: lead({ ...ready, is_demo: true }, approved, null), call: send, want: 'fait', stays: ['example.test'] },
  { fn: 'send-to-client-review', label: 'approbateurs illisibles', persona: lead(ready, approved, approver, { broken: ['client_mission_access'] }), call: send, want: 'panne' },
  { fn: 'send-to-client-review', label: 'messagerie en panne : envoi conservé', persona: lead(ready, approved, approver, { mail: 'panne' }), call: send, want: 'fait', deletes: 'email_log' },
  { fn: 'review-assessment', label: 'correction renvoyée, approbateur prévenu', persona: lead(withClient, corrected), call: approve, want: 'fait', stores: '"type":"client_review"', leaves: ['awa@example.test', 'Résultat à relire'], stays: ['Note interne'] },
  { fn: 'review-assessment', label: 'seconde correction du jour, sans nouvel e-mail', persona: lead(withClient, corrected, approver, { duplicates: ['email_log'] }), call: approve, want: 'fait', stores: '"type":"client_review"', stays: ['example.test'] },
  { fn: 'review-assessment', label: 'approbateurs illisibles : décision conservée', persona: lead(withClient, corrected, approver, { broken: ['client_mission_access'] }), call: approve, want: 'fait', stays: ['example.test'] },
  { fn: 'review-assessment', label: 'pendant les travaux, le client ne reçoit rien', persona: lead({ status: 'fieldwork', associate_id: null }, corrected), call: approve, want: 'fait', stays: ['example.test'] },
  { fn: 'client-review-assessment', label: 'contestation arrivée trop tard', persona: { ...client, changed: true }, call: contest, want: 'conflit' },
  { fn: 'client-review-assessment', label: 'contestation sans motif', persona: client, call: { body: { assessment_id: 'a', decision: 'rejected', comment: '  ' } }, want: 'invalide' },
  { fn: 'client-review-assessment', label: 'motif trop long', persona: client, call: { body: { assessment_id: 'a', decision: 'rejected', comment: 'x'.repeat(2001) } }, want: 'invalide' },
  { fn: 'client-review-assessment', label: 'réserve après une réponse', persona: client, call: reserve('Mesure prévue en mars'), want: 'fait', stores: '"p_reserve":true' },
  { fn: 'client-review-assessment', label: "réserve transmise à l'équipe", persona: client, call: reserve('Mesure prévue en mars'), want: 'fait', stores: 'Réserve : Mesure prévue en mars' },
  { fn: 'client-review-assessment', label: 'version relue transmise', persona: client, call: { body: { assessment_id: 'a', decision: 'approved', seen_contest_id: 'c1' } }, want: 'fait', stores: '"p_seen":"c1"' },
  { fn: 'client-review-assessment', label: 'réserve sans texte', persona: client, call: reserve(' '), want: 'invalide' },
  { fn: 'client-review-assessment', label: 'réserve sans contestation', persona: { ...client, tables: { ...client.tables, result_contests: null } }, call: reserve('x'), want: 'invalide' },
  { fn: 'client-review-assessment', label: 'contestations illisibles', persona: { ...client, broken: ['result_contests'] }, call: reserve('x'), want: 'panne' },
  { fn: 'client-approve-results', label: 'une seule notification, avec le nombre validé', persona: client, call: group(3), want: 'fait', stores: '2 résultats validés par le client' },
  { fn: 'client-approve-results', label: 'tout a déjà été traité', persona: { ...client, changed: true }, call: group(2), want: 'conflit' },
  { fn: 'client-approve-results', label: 'mission clôturée', persona: { ...client, row: { status: 'closure' } }, call: group(1), want: 'conflit' },
  { fn: 'client-approve-results', label: 'trop de résultats', persona: client, call: group(501), want: 'invalide' },
  { fn: 'submit-assessment', label: 'résultat contesté, sans réponse au client', persona: author, call: { body: { assessment_id: 'a' } }, want: 'invalide' },
  { fn: 'submit-assessment', label: 'résultat contesté, avec réponse', persona: author, call: { body: { assessment_id: 'a', contest_response: ' Preuve prise en compte ' } }, want: 'fait', stores: '"response":"Preuve prise en compte"' },
  { fn: 'submit-assessment', label: 'pendant les travaux, aucune réponse demandée', persona: { ...author, row: { status: 'fieldwork' } }, call: { body: { assessment_id: 'a' } }, want: 'fait' },
  { fn: 'client-review-assessment', label: "contestation, l'auditeur est prévenu", persona: client, call: contest, want: 'fait', stores: '"user_id":"auditeur"' },
  { fn: 'client-review-assessment', label: 'contestation avec son motif et son contrôle', persona: client, call: contest, want: 'fait', stores: 'Résultat A.8.13 contesté' },
]
