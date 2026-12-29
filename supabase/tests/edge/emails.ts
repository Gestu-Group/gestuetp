/** Invitations par e-mail : qui invite, pour quel compte, et des textes toujours échappés. */
import type { Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

const mailing: Partial<Persona> = {
  perms: ['*'], mail: 'ok', team: true,
  tables: {
    feature_flags: null, organizations: { name: 'Autorité <b>' }, 
    platform_roles: { name: 'Contrôleur' }, missions: { name: 'Contrôle 2026' },
    users: { first_name: 'Awa', last_name: 'Diallo' },
  },
}
const member = { email: 'a@example.test', first_name: 'Moussa', last_name: 'Fall', role_id: 'r', organization_id: 'org' }
const contact = { contact_name: 'Fatou Ndiaye', email: 'f@example.test', mission_id: 'm', permission: 'viewer' }

export const EMAILS: Scenario[] = [
  {
    fn: 'invite-member', label: "nom de l'invitant, rôle et organisation", persona: mailing, call: { body: member }, want: 'fait',
    leaves: ['Awa Diallo vous invite sur', 'Contrôleur', 'Autorité &lt;b&gt;', 'Bonjour Moussa', 'heure de Dakar', '#setup_token=', '"text":'], stays: ['Comply'],
  },
  {
    fn: 'invite-member', label: 'nouveau lien, sans répéter les noms', persona: mailing, call: { body: { ...member, resend: true } }, want: 'fait',
    leaves: ['Activez votre compte', 'nouveau lien'], stays: ['Comply', 'vous invite'],
  },
  {
    fn: 'invite-client', label: 'mission et invitant', persona: mailing, call: { body: { ...contact, cabinet_client_id: 'x' } }, want: 'fait',
    leaves: ['vous invite à suivre votre mission', 'Contrôle 2026', 'Bonjour Fatou,', 'Awa Diallo'],
  },
]
