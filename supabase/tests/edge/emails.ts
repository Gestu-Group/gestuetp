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

const flagged = (brand: Record<string, unknown> | null): Partial<Persona> => ({
  ...mailing,
  tables: { ...mailing.tables, feature_flags: { id: 'f', is_globally_enabled: true }, feature_flag_overrides: null, organization_branding: brand },
})

export const EMAILS: Scenario[] = [
  {
    fn: 'invite-member', label: 'marque blanche ouverte à tous, sans marque configurée', persona: flagged(null), call: { body: member }, want: 'fait',
    leaves: ['gestu-icon.png', 'Awa Diallo vous invite sur'], stays: ['propulsé par'],
  },
  {
    fn: 'invite-member', label: 'marque configurée, expéditeur au nom du cabinet', persona: flagged({ primary_color: '#24507A' }), call: { body: member }, want: 'fait',
    leaves: ['via Gëstu', 'propulsé par', '#24507A'], stays: ['gestu-icon.png'],
  },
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
