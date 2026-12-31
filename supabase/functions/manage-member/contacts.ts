import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { logActivity } from '../_shared/audit-log.ts'
import type { CallerProfile } from '../_shared/auth.ts'
import { canManagePortalOrg } from './access.ts'
import { refuse, type Result } from './result.ts'

interface Contact { id: string; user_id: string | null; contact_name: string; client_org_id: string }

/** Contact d'une organisation que l'appelant peut gérer, sinon null (sans dire s'il existe). */
async function manageableContact(admin: SupabaseClient, caller: CallerProfile, contactId: string): Promise<Contact | null> {
  const { data, error } = await admin.from('client_portal_contacts').select('id, user_id, contact_name, client_org_id').eq('id', contactId).maybeSingle()
  if (error) throw new Error(`client_portal_contacts: ${error.message}`)
  const contact = data as Contact | null
  return contact && await canManagePortalOrg(admin, caller, contact.client_org_id) ? contact : null
}

/** Retirer l'accès d'un contact à une mission, ou à toutes celles de l'appelant. */
export async function revokeAccess(admin: SupabaseClient, caller: CallerProfile, contactId: string, missionId: string | null): Promise<Result> {
  const contact = await manageableContact(admin, caller, contactId)
  if (!contact) return refuse(403, 'Vous ne pouvez pas gérer cet accès.')
  const { data: count, error } = await admin.rpc('revoke_portal_access', { p_contact: contact.id, p_cabinet: caller.organization_id, p_mission: missionId })
  if (error) throw new Error(`revoke_portal_access: ${error.message}`)
  if (!count) return refuse(409, 'Cette personne n\'a plus cet accès. Rechargez la page.')
  await logActivity(admin, {
    organizationId: caller.organization_id, actorUserId: caller.id, action: 'portal.access_revoked', targetType: 'portal_contact', targetId: contact.id,
    targetLabel: contact.contact_name, summary: `Accès au portail retiré : ${contact.contact_name}`, metadata: { mission_id: missionId, missions: count },
  })
  return { status: 200, body: { success: true } }
}

/** Supprimer un contact qui n'a pas de compte. Avec un compte, la suppression passe par lui. */
export async function removeContact(admin: SupabaseClient, caller: CallerProfile, contactId: string): Promise<Result> {
  const contact = await manageableContact(admin, caller, contactId)
  if (!contact) return refuse(403, 'Vous ne pouvez pas gérer cette personne.')
  if (contact.user_id) return refuse(409, 'Cette personne a maintenant un compte. Rechargez la page.')
  const { data: shared, error: sharedError } = await admin.rpc('org_followed_elsewhere', { p_org: contact.client_org_id, p_cabinet: caller.organization_id })
  if (sharedError) throw new Error(`org_followed_elsewhere: ${sharedError.message}`)
  if (shared !== false) return refuse(409, 'Ce client est aussi suivi par une autre organisation, qui utilise ses contacts. Cette personne ne peut pas être supprimée.')
  const { error } = await admin.rpc('remove_portal_contact', { p_contact: contact.id })
  if (error) throw new Error(`remove_portal_contact: ${error.message}`)
  await logActivity(admin, {
    organizationId: caller.organization_id, actorUserId: caller.id, action: 'portal_contact.deleted', targetType: 'portal_contact', targetId: contact.id,
    targetLabel: contact.contact_name, summary: `Contact du portail supprimé : ${contact.contact_name}`,
  })
  return { status: 200, body: { success: true } }
}
