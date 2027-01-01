/** Archiver et supprimer : qui peut le faire, sur quel compte, et ce qui l'empêche. */
import type { Call, Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

const act = (action: string, more: Record<string, unknown> = {}): Call => ({ body: { action, target_user_id: 'v', ...more } })
const member: Partial<Persona> = { perms: ['can_manage_members'], team: true, tables: { users: { role: 'auditor', first_name: 'Awa', last_name: 'Ba', deleted_at: null, is_platform_owner: false } } }
const portal: Partial<Persona> = { ...member, tables: { users: { ...member.tables?.users, role: 'client' } } }
const revoke: Call = { body: { action: 'revoke_access', contact_id: 'x', mission_id: 'm' } }
const contact: Call = { body: { action: 'delete', contact_id: 'x' } }
const client = (action: string): Call => ({ body: { id: 'x', action } })
const manager: Partial<Persona> = { perms: ['can_manage_clients'], tables: { cabinet_clients: { id: 'x', cabinet_id: 'org', client_org_id: null } } }

export const ACCOUNTS: Scenario[] = [
  { fn: 'manage-member', label: 'supprimer un membre', persona: member, call: act('delete'), want: 'fait', stores: '"action":"member.deleted"' },
  { fn: 'manage-member', label: 'archiver un membre', persona: member, call: act('suspend'), want: 'fait', stores: '"p_active":false' },
  { fn: 'manage-member', label: 'chef d’une mission en cours', persona: { ...member, blocker: 'Audit 2026' }, call: act('delete'), want: 'conflit' },
  { fn: 'manage-member', label: 'dernier administrateur', persona: { ...member, perms: ['*'] }, call: act('delete'), want: 'conflit' },
  { fn: 'manage-member', label: 'son propre compte', persona: member, call: act('delete', { target_user_id: 'u' }), want: 'invalide' },
  { fn: 'manage-member', label: 'compte déjà supprimé', persona: { ...member, tables: { users: { ...member.tables?.users, deleted_at: '2026-01-01' } } }, call: act('delete'), want: 'refusé' },
  { fn: 'manage-member', label: 'propriétaire de la plateforme', persona: { ...member, tables: { users: { ...member.tables?.users, is_platform_owner: true } } }, call: act('delete'), want: 'refusé' },
  { fn: 'manage-member', label: 'supprimer sans la permission', persona: { ...member, perms: ['can_manage_clients'] }, call: act('delete'), want: 'refusé' },
  { fn: 'manage-member', label: 'supprimer un utilisateur du portail', persona: portal, call: act('delete'), want: 'fait', stores: '"action":"portal_user.deleted"' },
  { fn: 'manage-member', label: 'utilisateur suivi aussi par un autre cabinet', persona: { ...portal, changed: true }, call: act('delete'), want: 'conflit' },
  { fn: 'manage-member', label: 'retirer un accès', persona: member, call: revoke, want: 'fait', stores: '"p_cabinet":"org"' },
  { fn: 'manage-member', label: 'retirer un accès sans la permission', persona: { ...member, perms: [] }, call: revoke, want: 'refusé' },
  { fn: 'manage-member', label: 'supprimer un administrateur sans l’être', persona: { ...member, perms: ['can_manage_members'], adminTarget: true }, call: act('delete'), want: 'refusé' },
  { fn: 'manage-member', label: 'rouvrir un compte fermé avec son client', persona: { ...portal, tables: { users: { ...portal.tables?.users, closed_with_client: 'x' } } }, call: act('reactivate'), want: 'conflit' },
  { fn: 'manage-member', label: 'supprimer un contact sans compte', persona: { ...member, tables: { client_portal_contacts: { user_id: null } } }, call: contact, want: 'fait', stores: '"action":"portal_contact.deleted"' },
  { fn: 'manage-member', label: 'supprimer un contact qui a un compte', persona: { ...member, tables: { client_portal_contacts: { user_id: 'v' } } }, call: contact, want: 'conflit' },
  { fn: 'manage-member', label: 'contact d’un client suivi ailleurs', persona: { ...member, changed: true, tables: { client_portal_contacts: { user_id: null } } }, call: contact, want: 'conflit' },
  { fn: 'manage-member', label: 'supprimer un contact sans la permission', persona: { ...member, perms: [], tables: { client_portal_contacts: { user_id: null } } }, call: contact, want: 'refusé' },
  { fn: 'manage-member', label: 'action inconnue', persona: member, call: act('x'), want: 'invalide' },
  { fn: 'update-client', label: 'archiver', persona: manager, call: client('archive'), want: 'fait', stores: '"action":"client.archived"' },
  { fn: 'update-client', label: 'supprimer', persona: manager, call: client('delete'), want: 'fait', stores: '"action":"client.deleted"' },
  { fn: 'update-client', label: 'archiver avec une mission en cours', persona: { ...manager, blocker: 'open_missions' }, call: client('archive'), want: 'conflit' },
  { fn: 'update-client', label: 'supprimer un client qui a une mission', persona: { ...manager, blocker: 'missions' }, call: client('delete'), want: 'conflit' },
  { fn: 'update-client', label: 'archiver le client d’un autre cabinet', persona: { ...manager, tables: { cabinet_clients: { id: 'x', cabinet_id: 'autre' } } }, call: client('archive'), want: 'refusé' },
]
