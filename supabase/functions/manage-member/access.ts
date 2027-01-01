import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import type { CallerProfile } from '../_shared/auth.ts'
import { hasCabinetPerm } from '../_shared/cabinet-permissions.ts'

export interface Target { id: string; organization_id: string; is_active: boolean; role: string; first_name: string; last_name: string; is_platform_owner: boolean; deleted_at: string | null; closed_with_client: string | null }

/** L'organisation auditée est-elle suivie par l'appelant, et peut-il en gérer les utilisateurs ? */
export async function canManagePortalOrg(admin: SupabaseClient, caller: CallerProfile, orgId: string): Promise<boolean> {
  const { data: fiches, error } = await admin.from('cabinet_clients').select('id').eq('cabinet_id', caller.organization_id).eq('client_org_id', orgId).limit(1)
  if (error) throw new Error(`cabinet_clients: ${error.message}`)
  const manager = await hasCabinetPerm(admin, caller.id, 'can_manage_members')
  if (fiches?.length) return manager
  // Assujetti ou filiale : permission explicite, jamais le droit ouvert par défaut des invitations.
  if (!manager && !(await hasCabinetPerm(admin, caller.id, 'can_manage_subsidiaries'))) return false
  const { data: tree, error: treeError } = await admin.rpc('get_subsidiary_ids', { parent_id: caller.organization_id })
  if (treeError) throw new Error(`get_subsidiary_ids: ${treeError.message}`)
  const ids = ((tree ?? []) as (string | { get_subsidiary_ids: string })[]).map((r) => (typeof r === 'string' ? r : r.get_subsidiary_ids))
  return ids.includes(orgId)
}

/** Peut-on gérer ce compte ? Un membre par son organisation, un client par une organisation qu'il représente. */
export async function canManageTarget(admin: SupabaseClient, caller: CallerProfile, target: Target): Promise<boolean> {
  if (target.role !== 'client') {
    return target.organization_id === caller.organization_id && await hasCabinetPerm(admin, caller.id, 'can_manage_members')
  }
  const { data, error } = await admin.from('client_portal_contacts').select('client_org_id').eq('user_id', target.id)
  if (error) throw new Error(`client_portal_contacts: ${error.message}`)
  for (const { client_org_id } of (data ?? []) as { client_org_id: string }[]) {
    if (await canManagePortalOrg(admin, caller, client_org_id)) return true
  }
  return false
}

/** Reste-t-il un autre membre actif qui peut gérer les rôles ? */
export async function hasOtherAdmin(admin: SupabaseClient, organizationId: string, exceptId: string): Promise<boolean> {
  const { data, error } = await admin.from('user_platform_roles')
    .select('user_id, platform_roles!inner(organization_id, permissions), users!user_platform_roles_user_id_fkey!inner(is_active)')
    .eq('platform_roles.organization_id', organizationId).eq('users.is_active', true).neq('user_id', exceptId)
  if (error) throw new Error(`user_platform_roles: ${error.message}`)
  // Cast : la jointure « !inner » rend un objet, que les types génériques décrivent comme une liste.
  const rows = (data ?? []) as unknown as { platform_roles: { permissions: Record<string, unknown> | null } }[]
  return rows.some((r) => r.platform_roles?.permissions?.can_manage_roles === true)
}
