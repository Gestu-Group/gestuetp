/** Échanges avec le client : documents, questionnaire, entretiens. Qui envoie, et qui est prévenu. */
import type { Call, Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

const contact = { client_portal_contacts: { client_org_id: 'ent', users: { id: 'v', first_name: 'Awa <b>', email: 'awa@example.test', is_active: true } } }
const catalog = { name: 'Politique de sauvegarde', control_id: 'k' }
const waiting = { id: 'x', status: 'pending', requested_by: 'demandeur', evidence_item_id: 'preuve', evidence_catalog: catalog }

const file = { path: 'missions/x/client/u/a.pdf', name: 'Procès-verbal.pdf' }
const client: Partial<Persona> = {
  role: 'client', team: true, row: { lead_auditor_id: 'chef', associate_id: 'associe' },
  tables: { documents: null, mission_evidence_requests: waiting }, received: [{ name: 'a.pdf', metadata: { size: 10, mimetype: 'application/pdf' } }],
}
const withRequest = (more: Record<string, unknown>): Partial<Persona> => ({ ...client, tables: { ...client.tables, mission_evidence_requests: { ...waiting, ...more } } })
const send = (more: Record<string, unknown> = {}): Call => ({ body: { step: 'submit', mission_id: 'm', evidence_request_id: 'x', files: [file], ...more } })
const prepare = (...names: string[]): Call => ({ body: { step: 'prepare', mission_id: 'm', files: names.map((name) => ({ name })) } })
const link: Call = { body: { step: 'link', mission_id: 'm', evidence_request_id: 'x', document_id: 'd' } }

const team: Partial<Persona> = { team: true, perms: ['*'], mail: 'ok', row: { name: 'Audit 2026' }, tables: { client_mission_access: contact, mission_evidence_requests: { status: 'pending' } } }
const teamMission = { id: 'm', name: 'Audit 2026', client_id: 'ent', cabinet_id: 'org', lead_auditor_id: 'u', associate_id: 'autre', status: 'fieldwork' }
const deciding = (status: string): Partial<Persona> => ({
  ...team, tables: { ...team.tables, mission_evidence_requests: { id: 'x', status, due_date: '2020-01-01', mission: teamMission, evidence_catalog: { id: 'c', ...catalog } } },
})
const ask = (more: Record<string, unknown> = {}): Call => ({ body: { mission_id: 'm', evidence_catalog_ids: ['c'], ...more } })
const decide = (action: string, response_text?: string): Call => ({ body: { evidence_request_id: 'x', action, response_text } })
const decline = (action: string, justification?: string): Call => ({ body: { evidence_request_id: 'x', action, reason: 'inexistant', justification } })

const interview = { id: 'x', mission_id: 'm', title: 'Sauvegardes', scheduled_date: '2098-06-30', scheduled_time: '10:30:00', location: 'Salle B', notes: 'Note interne', status: 'scheduled' }
const planner = (more: Record<string, unknown> = {}): Partial<Persona> => ({ ...team, tables: { ...team.tables, interview_schedules: { ...interview, ...more } } })
const announce = (event: string): Call => ({ body: { interview_id: 'x', event } })
const requester = (more: Record<string, unknown> = {}): Partial<Persona> => ({ ...client, tables: { interview_schedules: { ...interview, auditor_id: 'meneur', ...more } } })
const change = (message: string): Call => ({ body: { interview_id: 'x', message } })
const inDays = (n: number): string => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

export const EXCHANGES: Scenario[] = [
  // Dépôt par le client
  { fn: 'submit-client-document', label: 'droit d’envoi, sans écriture', persona: client, call: prepare('a.pdf', 'b.png'), want: 'essai' },
  { fn: 'submit-client-document', label: 'document rattaché à la demande', persona: client, call: send(), want: 'fait', stores: '"description":"[EVIDENCE:Politique de sauvegarde]"' },
  { fn: 'submit-client-document', label: 'enregistré à son nom', persona: client, call: send({ uploaded_by: 'chef' }), want: 'fait', stores: '"uploaded_by":"u"' },
  { fn: 'submit-client-document', label: 'taille et type lus au stockage', persona: client, call: send({ files: [{ ...file, size: 999 }] }), want: 'fait', stores: '"file_size":10,"mime_type":"application/pdf"' },
  { fn: 'submit-client-document', label: 'personne qui a demandé prévenue', persona: client, call: send(), want: 'fait', stores: '"user_id":"demandeur"' },
  { fn: 'submit-client-document', label: 'inscrit dans la piste d’audit', persona: client, call: send(), want: 'fait', stores: '"action":"document.client_submitted"' },
  { fn: 'submit-client-document', label: 'document libre', persona: client, call: send({ evidence_request_id: undefined }), want: 'fait', stores: '"evidence_request_id":null' },
  { fn: 'submit-client-document', label: 'fichier d’une autre mission', persona: client, call: send({ files: [{ ...file, path: 'missions/autre/client/u/a.pdf' }] }), want: 'invalide' },
  { fn: 'submit-client-document', label: 'fichier d’une autre personne', persona: client, call: send({ files: [{ ...file, path: 'missions/x/client/autre/a.pdf' }] }), want: 'invalide' },
  { fn: 'submit-client-document', label: 'fichier jamais arrivé', persona: { ...client, received: [] }, call: send(), want: 'invalide' },
  { fn: 'submit-client-document', label: 'fichier déjà enregistré', persona: { ...client, tables: { mission_evidence_requests: waiting } }, call: send(), want: 'invalide' },
  { fn: 'submit-client-document', label: 'format non accepté', persona: client, call: prepare('a.html'), want: 'invalide' },
  { fn: 'submit-client-document', label: 'demande déjà tranchée', persona: withRequest({ status: 'accepted' }), call: send(), want: 'conflit' },
  { fn: 'submit-client-document', label: 'demande d’une autre mission', persona: { ...client, tables: { documents: null, mission_evidence_requests: null } }, call: send(), want: 'conflit' },
  { fn: 'submit-client-document', label: 'après la clôture', persona: { ...client, row: { ...client.row, status: 'closure' } }, call: send(), want: 'conflit' },
  { fn: 'submit-client-document', label: 'dossier trop plein', persona: { ...client, received: Array.from({ length: 20 }, (_, i) => ({ name: `${i}.pdf`, created_at: new Date().toISOString(), metadata: { size: 1 } })) }, call: prepare('a.pdf'), want: 'conflit' },
  { fn: 'submit-client-document', label: 'document du dossier, emplacement relu par le serveur', persona: { ...client, tables: { mission_evidence_requests: waiting, documents: { file_name: 'pssi.pdf', file_path: 'missions/x/pssi.pdf', file_size: 5, mime_type: null } } }, call: { body: { ...link.body, file_path: 'missions/autre/secret.pdf' } }, want: 'fait', stores: '"file_path":"missions/x/pssi.pdf"' },
  { fn: 'submit-client-document', label: 'document déjà lié à cette demande', persona: { ...client, tables: { mission_evidence_requests: waiting, documents: { file_name: 'pssi.pdf', file_path: 'missions/x/pssi.pdf', evidence_request_id: 'x' } } }, call: link, want: 'conflit' },
  { fn: 'submit-client-document', label: 'document absent du dossier', persona: client, call: link, want: 'conflit' },
  // Demandes de l'équipe
  { fn: 'request-evidence', label: 'date limite à 15 jours', persona: team, call: ask(), want: 'fait', stores: `"due_date":"${inDays(15)}"` },
  { fn: 'request-evidence', label: 'date limite choisie', persona: team, call: ask({ response_days: 30 }), want: 'fait', stores: `"due_date":"${inDays(30)}"` },
  { fn: 'request-evidence', label: 'délai hors limites', persona: team, call: ask({ response_days: 0 }), want: 'invalide' },
  { fn: 'request-evidence', label: 'contacts prévenus', persona: team, call: ask(), want: 'fait', stores: '"title":"Document à envoyer"', leaves: ['awa@example.test', 'onglet=echanges'] },
  { fn: 'request-evidence', label: 'après la clôture', persona: { ...team, row: { ...team.row, status: 'closure' } }, call: ask(), want: 'conflit' },
  { fn: 'respond-evidence-decline', label: 'autre version d’un document reçu, motif hors de l’e-mail', persona: deciding('uploaded'), call: decide('reissue', 'Il manque la page 3'), want: 'fait', stores: 'Il manque la page 3', leaves: ['awa@example.test'], stays: ['Il manque la page 3', 'Politique de sauvegarde'] },
  { fn: 'respond-evidence-decline', label: 'nouvelle date limite', persona: deciding('uploaded'), call: decide('reissue', 'x'), want: 'fait', stores: `"due_date":"${inDays(15)}"` },
  { fn: 'respond-evidence-decline', label: 'autre version sans motif', persona: deciding('uploaded'), call: decide('reissue', ' '), want: 'invalide' },
  { fn: 'respond-evidence-decline', label: 'constat sur un document reçu', persona: deciding('uploaded'), call: decide('escalate'), want: 'conflit' },
  { fn: 'respond-evidence-decline', label: 'demande encore en attente', persona: deciding('pending'), call: decide('reissue', 'x'), want: 'conflit' },
  { fn: 'decline-evidence-request', label: 'équipe prévenue', persona: withRequest({}), call: decline('decline'), want: 'fait', stores: '"user_id":"associe"' },
  { fn: 'decline-evidence-request', label: 'annulation : la demande d’une autre version est gardée', persona: withRequest({ status: 'declined_by_client', auditor_decided_at: '2026-12-01T00:00:00Z' }), call: decline('cancel'), want: 'fait', stores: '"status":"reissued"' },
  { fn: 'decline-evidence-request', label: 'après la clôture', persona: { ...client, row: { ...client.row, status: 'closure' } }, call: decline('decline'), want: 'conflit' },
  { fn: 'launch-questionnaire', label: 'contacts prévenus', persona: { ...team, tables: { ...team.tables, questions: { code: 'GEN-1', sort_order: 1, prefill_source: null } } }, call: { body: { mission_id: 'm', due_date: '2098-06-30' } }, want: 'fait', stores: '30 juin 2098', leaves: ['awa@example.test'] },
  // Entretiens
  { fn: 'notify-interview', label: 'entretien prévu, sans la note interne', persona: planner(), call: announce('scheduled'), want: 'fait', stores: 'le 30 juin 2098 à 10:30, Salle B', leaves: ['awa@example.test'], stays: ['Note interne'] },
  { fn: 'notify-interview', label: 'suppression : retiré et annoncé', persona: planner(), call: announce('deleted'), want: 'fait', stores: 'Entretien annulé', deletes: 'interview_schedules' },
  { fn: 'notify-interview', label: 'entretien passé, rien à annoncer', persona: planner({ scheduled_date: '2020-01-01' }), call: announce('updated'), want: 'essai' },
  { fn: 'notify-interview', label: 'fausse annulation, rien à annoncer', persona: planner(), call: announce('cancelled'), want: 'essai' },
  { fn: 'notify-interview', label: 'annulation enregistrée', persona: planner({ status: 'cancelled' }), call: announce('cancelled'), want: 'fait', stores: 'Entretien annulé' },
  { fn: 'notify-interview', label: 'plusieurs entretiens, un seul message', persona: planner(), call: { body: { interview_ids: ['x', 'y'], event: 'scheduled' } }, want: 'fait', stores: 'Entretiens prévus' },
  { fn: 'notify-interview', label: 'horaire maintenu, demande fermée', persona: planner(), call: announce('kept'), want: 'fait', stores: 'Horaire maintenu' },
  { fn: 'request-interview-change', label: 'chef prévenu avec le message', persona: requester(), call: change('Plutôt jeudi matin'), want: 'fait', stores: 'Plutôt jeudi matin' },
  { fn: 'request-interview-change', label: 'auditeur de l’entretien prévenu', persona: requester(), call: change('x'), want: 'fait', stores: '"user_id":"meneur"' },
  { fn: 'request-interview-change', label: 'auditeur sorti de l’équipe, pas prévenu', persona: { ...requester(), tables: { ...requester({ auditor_id: 'parti' }).tables, mission_members: null } }, call: change('x'), want: 'fait', hides: '"user_id":"parti"' },
  { fn: 'request-interview-change', label: 'inscrit dans la piste d’audit', persona: requester(), call: change('x'), want: 'fait', stores: '"action":"interview.change_requested"' },
  { fn: 'request-interview-change', label: 'sans message', persona: requester(), call: change('  '), want: 'invalide' },
  { fn: 'request-interview-change', label: 'message trop long', persona: requester(), call: change('a'.repeat(1001)), want: 'invalide' },
  { fn: 'request-interview-change', label: 'entretien passé', persona: requester({ scheduled_date: '2020-01-01' }), call: change('x'), want: 'conflit' },
  { fn: 'request-interview-change', label: 'entretien annulé', persona: requester({ status: 'cancelled' }), call: change('x'), want: 'conflit' },
  { fn: 'request-interview-change', label: 'après la clôture', persona: { ...requester(), row: { ...client.row, status: 'closure' } }, call: change('x'), want: 'conflit' },
  { fn: 'notify-interview', label: 'avis inconnu', persona: planner(), call: announce('toString'), want: 'invalide' },
  { fn: 'notify-interview', label: 'hors équipe', persona: { ...planner(), team: false }, call: announce('deleted'), want: 'refusé' },
]
