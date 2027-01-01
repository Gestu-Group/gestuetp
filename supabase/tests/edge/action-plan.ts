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
const decide = (action: string, comment?: string): Call => ({ body: { car_id: 'x', action, comment, seen_at: '2026-12-28T10:00:00Z' } })
const plan = (action: string, more: Record<string, unknown> = {}): Call => ({ body: { mission_id: 'm', action, seen_at: '2026-12-28T10:00:00Z', car_id: 'x', ...more } })
const waiting = (more: Record<string, unknown> = {}): Partial<Persona> => ({ ...lead, tables: { ...lead.tables, corrective_action_requests: { ...car, status: 'open', response_due_date: '2098-01-14', ...more } } })

const file = { path: 'x/x/u/a.pdf', name: 'Procès-verbal.pdf' }
const prover: Partial<Persona> = { ...client, tables: { corrective_action_requests: { ...car, status: 'in_progress' } }, received: [{ name: 'a.pdf', metadata: { size: 10 } }] }
const prove = (more: Record<string, unknown> = {}): Call => ({ body: { step: 'submit', car_id: 'x', files: [file], ...more } })
const prepare = (...names: string[]): Call => ({ body: { step: 'prepare', car_id: 'x', files: names.map((name) => ({ name })) } })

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
  { fn: 'verify-car', label: 'preuve acceptée', persona: lead, call: decide('accept_proof'), want: 'fait', stores: '"p_decision":"proof_accepted"' },
  { fn: 'verify-car', label: 'preuve insuffisante, contact prévenu sans le constat', persona: lead, call: decide('reject_proof', 'Il manque le serveur B'), want: 'fait', stores: 'Il manque le serveur B', leaves: ['awa@example.test'], stays: ['Constat interne', 'serveur B'] },
  { fn: 'verify-car', label: 'preuve insuffisante sans motif', persona: lead, call: decide('reject_proof'), want: 'invalide' },
  { fn: 'verify-car', label: 'clôture sans preuve ni motif', persona: lead, call: decide('close_without_proof', '    '), want: 'invalide' },
  { fn: 'verify-car', label: 'clôture sans preuve, motif visible du client', persona: lead, call: decide('close_without_proof', 'Vérifié sur place'), want: 'fait', stores: '"action":"action_plan.closed_without_proof"' },
  { fn: 'submit-car-proof', label: 'preuve enregistrée, équipe prévenue', persona: prover, call: prove(), want: 'fait', stores: '"user_id":"associe"' },
  { fn: 'submit-car-proof', label: 'taille lue au stockage', persona: prover, call: prove({ files: [{ ...file, size: 999 }] }), want: 'fait', stores: '"size":10' },
  { fn: 'submit-car-proof', label: 'inscrite dans la piste d’audit', persona: prover, call: prove(), want: 'fait', stores: '"action":"action_plan.proof_submitted"' },
  { fn: 'submit-car-proof', label: 'droit d’envoi, sans écriture', persona: prover, call: prepare('a.pdf', 'b.png'), want: 'essai' },
  { fn: 'verify-car', label: 'sans la version lue', persona: lead, call: { body: { car_id: 'x', action: 'accept_proof' } }, want: 'invalide' },
  { fn: 'submit-car-proof', label: 'nom qui déguise son extension', persona: prover, call: prepare('facture\u202Efdp.xls'), want: 'invalide' },
  { fn: 'submit-car-proof', label: 'dossier trop plein', persona: { ...prover, received: Array.from({ length: 20 }, (_, i) => ({ name: `${i}.pdf`, created_at: new Date().toISOString(), metadata: { size: 1 } })) }, call: prepare('a.pdf'), want: 'conflit' },
  { fn: 'submit-car-proof', label: 'fichiers abandonnés retirés', persona: { ...prover, received: [{ name: 'vieux.pdf', created_at: '2020-01-01T00:00:00Z', metadata: { size: 1 } }] }, call: prepare('a.pdf'), want: 'fait', stores: '"prefixes":["x/x/u/vieux.pdf"]' },
  { fn: 'submit-car-proof', label: 'format non accepté', persona: prover, call: prepare('a.html'), want: 'invalide' },
  { fn: 'submit-car-proof', label: 'nom qui change de dossier', persona: prover, call: prepare('../a.pdf'), want: 'invalide' },
  { fn: 'submit-car-proof', label: 'sans fichier', persona: prover, call: prove({ files: [] }), want: 'invalide' },
  { fn: 'submit-car-proof', label: 'trop de fichiers', persona: prover, call: prepare(...Array.from({ length: 6 }, (_, i) => `${i}.pdf`)), want: 'invalide' },
  { fn: 'submit-car-proof', label: 'fichier jamais arrivé', persona: { ...prover, received: [] }, call: prove(), want: 'invalide' },
  { fn: 'submit-car-proof', label: 'fichier vide', persona: { ...prover, received: [{ name: 'a.pdf', metadata: { size: 0 } }] }, call: prove(), want: 'invalide' },
  { fn: 'submit-car-proof', label: 'fichier d’une autre personne', persona: prover, call: prove({ files: [{ ...file, path: 'x/x/autre/a.pdf' }] }), want: 'invalide' },
  { fn: 'submit-car-proof', label: 'même fichier deux fois', persona: prover, call: prove({ files: [file, file] }), want: 'invalide' },
  { fn: 'submit-car-proof', label: 'texte trop long', persona: prover, call: prove({ comment: 'x'.repeat(2001) }), want: 'invalide' },
  { fn: 'submit-car-proof', label: 'plan pas encore accepté', persona: { ...prover, tables: { corrective_action_requests: { ...car, status: 'client_responded' } } }, call: prove(), want: 'conflit' },
  { fn: 'submit-car-proof', label: 'déjà envoyée par une autre personne', persona: { ...prover, changed: true }, call: prove(), want: 'conflit' },
  { fn: 'submit-car-proof', label: 'action saisie par le régulateur, sans mission', persona: { ...prover, tables: { corrective_action_requests: { ...car, mission_id: null } } }, call: prove(), want: 'refusé' },
  { fn: 'generate-action-plan', label: 'plan suivi, contacts prévenus sans le constat', persona: lead, call: plan('send'), want: 'fait', text: '"informed":1', stores: '"type":"car"', leaves: ['awa@example.test', 'onglet=plan-action', 'Répondre aux actions'], stays: ['Constat interne'] },
  { fn: 'generate-action-plan', label: 'délai de réponse et version relue transmis', persona: lead, call: plan('send', { response_days: 30 }), want: 'fait', stores: '"p_response_days":30,"p_seen":"2026-12-28T10:00:00Z"' },
  { fn: 'generate-action-plan', label: 'inscrit dans la piste d’audit', persona: lead, call: plan('send'), want: 'fait', stores: '"action":"action_plan.sent"' },
  { fn: 'generate-action-plan', label: 'plan remis sans suivi, aucune réponse demandée', persona: { ...lead, changed: true }, call: plan('send'), want: 'fait', leaves: ['Lire le plan'], stays: ['Répondre aux actions'] },
  { fn: 'generate-action-plan', label: 'plan modifié depuis la relecture', persona: { ...lead, blocker: 'changed' }, call: plan('send'), want: 'conflit', stays: ['example.test'] },
  { fn: 'generate-action-plan', label: 'plan déjà envoyé', persona: { ...lead, blocker: 'sent' }, call: plan('send'), want: 'conflit', stays: ['example.test'] },
  { fn: 'generate-action-plan', label: 'sans la version relue', persona: lead, call: plan('send', { seen_at: null }), want: 'conflit' },
  { fn: 'generate-action-plan', label: 'délai de réponse hors limites', persona: lead, call: plan('send', { response_days: 0 }), want: 'invalide' },
  { fn: 'generate-action-plan', label: 'ancien écran encore ouvert', persona: lead, call: { body: { mission_id: 'm', response_days: 15 } }, want: 'invalide' },
  { fn: 'generate-action-plan', label: 'envoi par un simple membre', persona: { ...lead, row: { lead_auditor_id: 'autre', associate_id: 'autre' } }, call: plan('send'), want: 'refusé' },
  { fn: 'generate-action-plan', label: 'suivi ouvert, client prévenu', persona: lead, call: plan('open_follow_up'), want: 'fait', stores: '"action":"action_plan.follow_up_opened"', leaves: ['awa@example.test'] },
  { fn: 'generate-action-plan', label: 'suivi déjà ouvert', persona: { ...lead, changed: true }, call: plan('open_follow_up'), want: 'conflit', stays: ['example.test'] },
  { fn: 'generate-action-plan', label: 'rappel d’une réponse', persona: waiting(), call: plan('remind'), want: 'fait', stores: 'last_reminder_at', leaves: ['awa@example.test', '14 janvier 2098'], stays: ['Constat interne'] },
  { fn: 'generate-action-plan', label: 'rappel sans interlocuteur : la relance reste possible', persona: { ...waiting(), tables: { ...waiting().tables, client_mission_access: null } }, call: plan('remind'), want: 'conflit', stays: ['example.test'] },
  { fn: 'generate-action-plan', label: 'rappel d’une action terminée', persona: waiting({ status: 'verified' }), call: plan('remind'), want: 'conflit', stays: ['example.test'] },
  { fn: 'generate-action-plan', label: 'rappel d’une action remise sans suivi', persona: waiting({ status: 'delivered' }), call: plan('remind'), want: 'conflit', stays: ['example.test'] },
  { fn: 'respond-car', label: 'action remise sans suivi', persona: { ...client, changed: true, tables: { corrective_action_requests: { ...car, status: 'delivered' } } }, call: answer(), want: 'conflit' },
  { fn: 'submit-car-proof', label: 'preuve sur une action remise sans suivi', persona: { ...prover, tables: { corrective_action_requests: { ...car, status: 'delivered' } } }, call: prove(), want: 'conflit' },
]
