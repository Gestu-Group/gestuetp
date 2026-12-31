/** Observations du client, décision de l'équipe, clôture et rapport final. */
import type { Call, Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

const send: Call = { body: { mission_id: 'm', response_days: 10, comment: 'Bonne lecture' } }
const approve: Call = { body: { assessment_id: 'a', decision: 'approved' } }

const contact = { client_portal_contacts: { client_org_id: 'ent', users: { id: 'v', first_name: 'Awa <b>', email: 'awa@example.test', is_active: true } } }
/** L'appelant est chef de mission. */
const lead = (mission: Record<string, unknown>, assessment: Record<string, unknown>, access: Record<string, unknown> | null = contact, more: Partial<Persona> = {}): Partial<Persona> => ({
  team: true, perms: ['*'], mail: 'ok',
  tables: { missions: { kind: 'audit', name: 'Audit 2026', ...mission }, control_assessments: assessment, client_mission_access: access, feature_flags: null },
  ...more,
})
const ready = { status: 'internal_review' }
const approved = { status: 'approved' }
const step = { status: 'client_review' }

// Le client
const client: Partial<Persona> = {
  role: 'client', team: true, row: { status: 'client_review', lead_auditor_id: 'chef' },
  tables: { control_assessments: { status: 'approved', auditor_id: 'auditeur', control: { code: 'A.8.13' } } },
}
const file = { path: 'x/x/u/a.pdf', name: 'a.pdf' }
const observe = (more: Record<string, unknown> = {}): Call => ({ body: { step: 'submit', assessment_id: 'a', kind: 'reconsider', text: 'Preuve oubliée', ...more } })
const prepare = (...names: string[]): Call => ({ body: { step: 'prepare', assessment_id: 'a', files: names.map((name) => ({ name })) } })
const received: Partial<Persona> = { ...client, received: [{ name: 'a.pdf', metadata: { size: 10 } }] }

// La décision de l'équipe
const decide = (more: Record<string, unknown>): Call => ({ body: { observation_id: 'o', decision: 'kept', ...more } })
const examined = lead(step, { auditor_id: 'auditeur', control: { code: 'A.8.13' } })

// La clôture
const associate = (mission: Record<string, unknown>, more: Partial<Persona> = {}): Partial<Persona> => ({
  ...lead({ associate_id: 'u', lead_auditor_id: 'chef', ...mission }, approved), ...more,
})
const end = (action: string, more: Record<string, unknown> = {}): Call => ({ body: { mission_id: 'm', action, ...more } })
const confirm = end('close', { conclusion: 'conformant', comment: null, unexamined: ['o'] })
const closed = { status: 'closure', audit_conclusion: 'conformant' }
const report = (row: Record<string, unknown>, more: Partial<Persona> = {}): Partial<Persona> => {
  const p = associate(closed)
  return { ...p, tables: { ...p.tables, reports: { file_path: null, delivered_at: null, ...row } }, stored: '%PDF-1.7 essai', ...more }
}
const path = 'x/00000000-0000-4000-8000-000000000001.pdf'
const save = (more: Record<string, unknown> = {}): Call => end('save_report', { path, deliver: true, ...more })

// Qui choisit l'associé
const team = (action: string, more: Record<string, unknown>): Call => ({ body: { mission_id: 'm', action, ...more } })
const chief = (member: string): Partial<Persona> => ({ team: true, perms: ['*'], tables: { missions: { lead_auditor_id: 'u', associate_id: 'z' }, mission_members: { user_id: member } } })

// La note de cadrage
const scoping = { status: 'scoping' }
const share: Call = { body: { mission_id: 'm', scoping_note: { action: 'share', commitments: 'Fournir les documents', limits: 'Pas de certificat', requested_from: 'v' } } }
const recall: Call = { body: { mission_id: 'm', scoping_note: { action: 'remind' } } }
const noted = (note: Record<string, unknown> | null): Partial<Persona> => {
  const p = lead(scoping, {})
  return { ...p, tables: { ...p.tables, mission_scoping_notes: note } }
}
const awaited = { version: 2, approval_requested: true, requested_from: 'v', response: null }

export const CLIENT_REVIEW: Scenario[] = [
  { fn: 'manage-team', label: 'associé ajouté comme un membre', persona: chief('a'), call: team('add', { user_id: 'v', role: 'associate' }), want: 'invalide' },
  { fn: 'manage-team', label: 'associé retiré par le chef de mission', persona: chief('z'), call: team('remove', { member_id: 'x' }), want: 'refusé' },
  { fn: 'manage-team', label: 'chef de mission qui se retire', persona: chief('u'), call: team('remove', { member_id: 'x' }), want: 'refusé' },
  { fn: 'manage-team', label: 'auditeur retiré', persona: chief('a'), call: team('remove', { member_id: 'x' }), want: 'fait', deletes: 'mission_members' },
  { fn: 'send-to-client-review', label: 'contact prévenu par e-mail', persona: lead(ready, approved), call: send, want: 'fait', stores: '"type":"client_review"', leaves: ['awa@example.test', 'Résultats de l', 'Awa &lt;b&gt;', '/client/missions/'] },
  { fn: 'send-to-client-review', label: 'message du chef dans l’application', persona: lead(ready, approved), call: send, want: 'fait', stores: 'Bonne lecture' },
  { fn: 'send-to-client-review', label: 'les contrôles restent approuvés', persona: lead(ready, approved), call: send, want: 'fait', hides: '"status":"in_review"' },
  { fn: 'send-to-client-review', label: 'date limite enregistrée', persona: lead(ready, approved), call: send, want: 'fait', stores: '"observations_due_date":"20' },
  { fn: 'send-to-client-review', label: 'délai hors limites', persona: lead(ready, approved), call: { body: { mission_id: 'm', response_days: 0 } }, want: 'invalide' },
  { fn: 'send-to-client-review', label: 'aucun contact', persona: lead(ready, approved, null), call: send, want: 'conflit', stays: ['example.test'] },
  { fn: 'send-to-client-review', label: 'aucun contact, démonstration', persona: lead({ ...ready, is_demo: true }, approved, null), call: send, want: 'fait', stays: ['example.test'] },
  { fn: 'send-to-client-review', label: 'mission sur sa propre organisation', persona: lead({ ...ready, client_id: 'org' }, approved), call: send, want: 'conflit' },
  { fn: 'send-to-client-review', label: 'contacts illisibles', persona: lead(ready, approved, contact, { broken: ['client_mission_access'] }), call: send, want: 'panne' },
  { fn: 'send-to-client-review', label: 'messagerie en panne : transmission conservée', persona: lead(ready, approved, contact, { mail: 'panne' }), call: send, want: 'fait', deletes: 'email_log' },

  { fn: 'client-review-assessment', label: 'observation enregistrée, équipe prévenue', persona: client, call: observe(), want: 'fait', stores: '"user_id":"chef"' },
  { fn: 'client-review-assessment', label: 'inscrite dans la piste d’audit', persona: client, call: observe(), want: 'fait', stores: '"action":"observation.received"' },
  { fn: 'client-review-assessment', label: 'taille du document lue au stockage', persona: received, call: observe({ files: [{ ...file, size: 999 }] }), want: 'fait', stores: '"p_file_size":10' },
  { fn: 'client-review-assessment', label: 'document jamais arrivé', persona: { ...received, received: [] }, call: observe({ files: [file] }), want: 'invalide' },
  { fn: 'client-review-assessment', label: 'document d’une autre personne', persona: received, call: observe({ files: [{ ...file, path: 'x/x/autre/a.pdf' }] }), want: 'invalide' },
  { fn: 'client-review-assessment', label: 'droit d’envoi, sans écriture', persona: client, call: prepare('a.pdf'), want: 'essai' },
  { fn: 'client-review-assessment', label: 'document qui n’est pas un PDF', persona: client, call: prepare('a.docx'), want: 'invalide' },
  { fn: 'client-review-assessment', label: 'deux documents', persona: client, call: prepare('a.pdf', 'b.pdf'), want: 'invalide' },
  { fn: 'client-review-assessment', label: 'sans explication', persona: client, call: observe({ text: '  ' }), want: 'invalide' },
  { fn: 'client-review-assessment', label: 'texte trop long', persona: client, call: observe({ text: 'x'.repeat(2001) }), want: 'invalide' },
  { fn: 'client-review-assessment', label: 'une observation attend déjà', persona: { ...client, changed: true }, call: observe(), want: 'conflit' },
  { fn: 'client-review-assessment', label: 'mission clôturée', persona: { ...client, row: { status: 'closure' } }, call: observe(), want: 'conflit' },
  { fn: 'client-review-assessment', label: 'pendant la revue interne', persona: { ...client, row: { status: 'internal_review' } }, call: observe(), want: 'conflit' },
  { fn: 'client-review-assessment', label: 'réserve d’un approbateur', persona: client, call: observe({ kind: 'reserve' }), want: 'fait', stores: '"p_kind":"reserve"' },
  { fn: 'client-review-assessment', label: 'réserve d’un contributeur', persona: { ...client, tables: { ...client.tables, client_mission_access: { permission: 'contributor' } } }, call: observe({ kind: 'reserve' }), want: 'refusé' },

  { fn: 'review-assessment', label: 'conclusion maintenue, client prévenu', persona: examined, call: decide({ response: 'Constat maintenu' }), want: 'fait', stores: '"p_change":false', leaves: ['awa@example.test', 'Réponse à votre observation'], stays: ['Constat maintenu'] },
  { fn: 'review-assessment', label: 'observation retenue, auditeur prévenu', persona: examined, call: decide({ decision: 'changed', instruction: 'Revoir le niveau' }), want: 'fait', stores: '"user_id":"auditeur"', stays: ['Revoir le niveau'] },
  { fn: 'review-assessment', label: 'observation retenue sans consigne', persona: examined, call: decide({ decision: 'changed' }), want: 'invalide' },
  { fn: 'review-assessment', label: 'observation déjà examinée', persona: { ...examined, changed: true }, call: decide({}), want: 'conflit' },
  { fn: 'review-assessment', label: 'observation après la clôture', persona: lead({ status: 'closure' }, {}), call: decide({}), want: 'conflit' },
  { fn: 'review-assessment', label: 'observation examinée par un simple membre', persona: { ...examined, tables: { ...examined.tables, missions: { status: 'client_review', lead_auditor_id: 'chef', associate_id: 'z' } } }, call: decide({}), want: 'refusé' },
  { fn: 'review-assessment', label: 'nouveau résultat annoncé au client', persona: associate(step, { tables: { ...associate(step).tables, control_assessments: { status: 'in_review', auditor_id: 'x', observations: 'Note interne' } } }), call: approve, want: 'fait', leaves: ['awa@example.test', 'Résultat revu'], stays: ['Note interne'] },
  { fn: 'review-assessment', label: 'pendant les travaux, le client ne reçoit rien', persona: lead({ status: 'fieldwork', associate_id: null }, { status: 'submitted', auditor_id: 'x' }), call: approve, want: 'fait', stays: ['example.test'] },
  { fn: 'remind-client', label: 'rappel sur les résultats', persona: lead(step, {}), call: { body: { mission_id: 'm', observations: true } }, want: 'fait', leaves: ['awa@example.test', 'Rappel'] },
  { fn: 'remind-client', label: 'rappel après la clôture', persona: lead({ status: 'closure' }, {}), call: { body: { mission_id: 'm', observations: true } }, want: 'conflit' },
  { fn: 'remind-client', label: 'note partagée, client prévenu', persona: lead(scoping, {}), call: share, want: 'fait', text: '"version":2', stores: '"p_requested_from":"v"', leaves: ['awa@example.test', 'Note de cadrage', '/note'], stays: ['Pas de certificat'] },
  { fn: 'remind-client', label: 'note sans objectifs', persona: lead(scoping, {}, contact, { changed: true }), call: share, want: 'invalide', stays: ['example.test'] },
  { fn: 'remind-client', label: 'note partagée par un simple membre', persona: { ...lead(scoping, {}), tables: { missions: { status: 'scoping', lead_auditor_id: 'chef', associate_id: 'z' } } }, call: share, want: 'refusé' },
  { fn: 'remind-client', label: 'note d’une mission sur sa propre organisation', persona: lead({ ...scoping, client_id: 'org' }, {}), call: share, want: 'fait', stays: ['example.test'] },
  { fn: 'remind-client', label: 'rappel sur la note', persona: noted(awaited), call: recall, want: 'fait', leaves: ['awa@example.test'] },
  { fn: 'remind-client', label: 'rappel après la réponse', persona: noted({ ...awaited, response: 'agreed' }), call: recall, want: 'conflit' },

  { fn: 'close-mission', label: 'demande du chef, associé prévenu', persona: lead({ ...step, associate_id: 'z' }, {}), call: end('request'), want: 'fait', stores: '"user_id":"z"' },
  { fn: 'close-mission', label: 'demande avec une correction en cours', persona: lead({ ...step, associate_id: 'z' }, {}, contact, { blocker: 'controls' }), call: end('request'), want: 'conflit' },
  { fn: 'close-mission', label: 'demande sans associé', persona: lead({ ...step, associate_id: null }, {}), call: end('request'), want: 'conflit' },
  { fn: 'close-mission', label: 'clôture par le chef', persona: lead({ ...step, associate_id: 'z' }, {}), call: confirm, want: 'refusé' },
  { fn: 'close-mission', label: 'clôture par l’associé', persona: associate(step), call: confirm, want: 'fait', stores: '"unexamined_observations":1' },
  { fn: 'close-mission', label: 'conclusion changée depuis la lecture', persona: associate(step, { changed: true }), call: confirm, want: 'conflit' },
  { fn: 'close-mission', label: 'modification demandée, chef prévenu', persona: associate(step), call: end('return', { note: 'Préciser les priorités' }), want: 'fait', stores: '"user_id":"chef"' },
  { fn: 'close-mission', label: 'modification sans explication', persona: associate(step), call: end('return', { note: ' ' }), want: 'invalide' },
  { fn: 'close-mission', label: 'rapport avant la clôture', persona: associate(step), call: end('prepare_report'), want: 'conflit' },
  { fn: 'close-mission', label: 'rapport sans conclusion', persona: associate({ status: 'closure', audit_conclusion: null }), call: end('prepare_report'), want: 'conflit' },
  { fn: 'close-mission', label: 'rapport déjà enregistré, sans nouvel envoi', persona: report({ file_path: 'm/a.pdf' }), call: end('prepare_report'), want: 'conflit' },
  { fn: 'close-mission', label: 'rapport déjà enregistré', persona: report({ file_path: 'm/a.pdf' }), call: save(), want: 'conflit' },
  { fn: 'close-mission', label: 'rapport d’un autre dossier', persona: report({}), call: save({ path: 'autre/00000000-0000-4000-8000-000000000001.pdf' }), want: 'invalide' },
  { fn: 'close-mission', label: 'fichier qui n’est pas un PDF', persona: report({}, { stored: '<html>' }), call: save(), want: 'invalide' },
  { fn: 'close-mission', label: 'rapport enregistré avec son empreinte, puis remis', persona: report({}), call: save(), want: 'fait', text: '"delivered":true', stores: '"file_sha256":"', leaves: ['awa@example.test', 'Rapport final'] },
  { fn: 'close-mission', label: 'rapport enregistré, non remis', persona: report({}), call: save({ deliver: false }), want: 'fait', text: '"delivered":false', stays: ['example.test'] },
  { fn: 'close-mission', label: 'remise plus tard', persona: report({ file_path: 'm/a.pdf' }), call: end('deliver_report'), want: 'fait', leaves: ['awa@example.test'] },
  { fn: 'close-mission', label: 'rapport déjà remis', persona: report({ file_path: 'm/a.pdf', delivered_at: '2026-12-30' }), call: end('deliver_report'), want: 'conflit' },
]
