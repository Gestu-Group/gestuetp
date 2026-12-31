/** Invitations par e-mail : qui invite, pour quel compte, et des textes toujours échappés. */
import type { Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

const mailing: Partial<Persona> = {
  perms: ['*'], mail: 'ok', team: true,
  tables: {
    feature_flags: null, organizations: { name: 'Autorité <b>' }, 
    platform_roles: { name: 'Contrôleur' }, missions: { name: 'Contrôle 2026' },
    users: { role: 'client', first_name: 'Awa', last_name: 'Diallo' },
  },
}
const member = { email: 'a@example.test', first_name: 'Moussa', last_name: 'Fall', role_id: 'r', organization_id: 'org' }
const contact = { contact_name: 'Fatou Ndiaye', email: 'f@example.test', mission_id: 'm', permission: 'viewer' }

const flagged = (brand: Record<string, unknown> | null): Partial<Persona> => ({
  ...mailing,
  tables: { ...mailing.tables, feature_flags: { id: 'f', is_globally_enabled: true }, feature_flag_overrides: null, organization_branding: brand },
})

const waiting: Partial<Persona> = { ...mailing, tables: { ...mailing.tables, client_portal_contacts: { contact_name: 'Fatou Ndiaye', email: 'f@example.test' }, users: { role: 'client', last_sign_in_at: null, password_changed_at: null, first_name: 'Awa', last_name: 'Diallo' } } }
const again = { resend: true, mission_id: 'm', email: 'f@example.test' }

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
  { fn: 'invite-client', label: 'domaine sans messagerie', persona: mailing, call: { body: { ...contact, email: 'f@inconnu.test', cabinet_client_id: 'x' } }, want: 'invalide', stays: ['setup_token'] },
  { fn: 'invite-client', label: "adresse d'un compte d'équipe", persona: { ...mailing, tables: { ...mailing.tables, users: { role: 'auditor' } } }, call: { body: { ...contact, cabinet_client_id: 'x' } }, want: 'conflit', stays: ['setup_token'] },
  { fn: 'invite-client', label: 'nouveau lien', persona: waiting, call: { body: again }, want: 'fait', leaves: ['#setup_token=', 'Contrôle 2026'] },
  { fn: 'invite-client', label: 'nouveau lien, compte déjà activé', persona: { ...waiting, tables: { ...waiting.tables, users: { role: 'client', last_sign_in_at: '2026-01-01' } } }, call: { body: again }, want: 'conflit', stays: ['setup_token'] },
  { fn: 'invite-client', label: "nouveau lien, mission d'un autre cabinet", persona: { ...waiting, rowsOrg: 'autre' }, call: { body: again }, want: 'refusé', stays: ['setup_token'] },
  { fn: 'invite-assujetti', label: 'nouveau lien', persona: waiting, call: { body: again }, want: 'fait', leaves: ['#setup_token='] },
  { fn: 'invite-member', label: 'domaine sans messagerie', persona: mailing, call: { body: { ...member, email: 'a@inconnu.test' } }, want: 'invalide', stays: ['setup_token'] },
]
