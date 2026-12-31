import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { authenticateCaller, type CallerProfile } from '../_shared/auth.ts'
import { logActivity } from '../_shared/audit-log.ts'
import { hasCabinetPerm } from '../_shared/cabinet-permissions.ts'
import { canManagePortalOrg, canManageTarget, hasOtherAdmin, type Target } from './access.ts'

/**
 * Edge Function : manage-member
 *
 * Comptes d'une organisation et utilisateurs du portail de ses clients ou assujettis :
 *   - 'suspend'       → fermer le compte (réversible, sessions arrêtées)
 *   - 'reactivate'    → le rouvrir
 *   - 'delete'        → supprimer le compte ; le nom reste sur le travail d'audit
 *   - 'revoke_access' → retirer l'accès d'un contact à une mission, ou à toutes
 *
 * Refus : son propre compte, un compte hors périmètre, le dernier administrateur, un chef de
 * mission ou associé qui n'est pas remplacé, un utilisateur du portail suivi par d'autres.
 */
type AccountAction = 'suspend' | 'reactivate' | 'delete'
interface Payload { action?: string; target_user_id?: string; contact_id?: string; mission_id?: string }
interface Result { status: number; body: Record<string, unknown> }

const ACTIONS: AccountAction[] = ['suspend', 'reactivate', 'delete']
const PAST: Record<AccountAction, { action: string; member: string; portal: string }> = {
  suspend: { action: 'deactivated', member: 'Membre archivé', portal: 'Utilisateur du portail archivé' },
  reactivate: { action: 'reactivated', member: 'Membre réactivé', portal: 'Utilisateur du portail réactivé' },
  delete: { action: 'deleted', member: 'Membre supprimé', portal: 'Utilisateur du portail supprimé' },
}
const refuse = (status: number, error: string): Result => ({ status, body: { error } })

async function changeAccount(admin: SupabaseClient, caller: CallerProfile, action: AccountAction, targetId: string): Promise<Result> {
  if (targetId === caller.id) return refuse(400, 'Vous ne pouvez pas modifier votre propre compte.')
  const { data, error } = await admin.from('users')
    .select('id, organization_id, is_active, role, first_name, last_name, is_platform_owner, deleted_at, closed_with_client').eq('id', targetId).maybeSingle()
  if (error) throw new Error(`users: ${error.message}`)
  const target = data as Target | null
  // Même réponse pour un compte absent ou hors périmètre : ne pas révéler qu'il existe.
  if (!target || target.deleted_at || !(await canManageTarget(admin, caller, target))) return refuse(403, 'Vous ne pouvez pas gérer ce compte.')
  if (target.is_platform_owner) return refuse(403, 'Ce compte ne peut pas être modifié ici.')
  const isClient = target.role === 'client'

  if (isClient) {
    const { data: shared, error: sharedError } = await admin.rpc('portal_account_shared', { p_user: target.id, p_cabinet: caller.organization_id })
    if (sharedError) throw new Error(`portal_account_shared: ${sharedError.message}`)
    if (shared !== false) return refuse(409, 'Cette personne travaille aussi avec une autre organisation. Retirez seulement son accès à vos missions.')
    if (action === 'reactivate' && target.closed_with_client) return refuse(409, 'Ce client est archivé. Rétablissez-le pour rouvrir ses comptes.')
  } else if (action !== 'reactivate') {
    const isAdmin = await hasCabinetPerm(admin, target.id, 'can_manage_roles')
    if (isAdmin && action === 'delete' && !(await hasCabinetPerm(admin, caller.id, 'can_manage_roles'))) {
      return refuse(403, 'Seul un administrateur peut supprimer un autre administrateur.')
    }
    if (isAdmin && !(await hasOtherAdmin(admin, caller.organization_id, target.id))) {
      return refuse(409, 'C\'est le dernier administrateur de votre organisation. Donnez d\'abord ce rôle à une autre personne.')
    }
    const { data: missions, error: leadError } = await admin.rpc('open_mission_leads', { p_user: target.id })
    if (leadError) throw new Error(`open_mission_leads: ${leadError.message}`)
    const names = ((missions ?? []) as { name: string }[]).map((m) => m.name)
    if (names.length) {
      const more = names.length > 3 ? ` et ${names.length - 3} autre${names.length > 4 ? 's' : ''}` : ''
      return refuse(409, `Cette personne est chef de mission ou associée sur : ${names.slice(0, 3).join(', ')}${more}. Remplacez-la d'abord.`)
    }
  }

  const { data: outcome, error: changeError } = action === 'delete'
    ? await admin.rpc('close_account', { p_user: target.id })
    : await admin.rpc('set_account_active', { p_user: target.id, p_active: action === 'reactivate' })
  if (changeError) {
    console.error('[manage-member]', action, changeError.message)
    if (changeError.message.startsWith('Quota')) return refuse(409, changeError.message.replace('Désactivez', 'Archivez'))
    if (changeError.message.startsWith('Compte protégé')) return refuse(409, 'Cette personne dirige une mission en cours ou est le dernier administrateur. Rechargez la page.')
    return refuse(500, 'Le compte n\'a pas été modifié. Réessayez dans un instant.')
  }
  if (outcome === false || outcome === 'missing') return refuse(409, 'Ce compte vient d\'être modifié. Rechargez la page.')

  const name = `${target.first_name} ${target.last_name}`.trim()
  if (action !== 'delete' && !isClient) {
    const { error: logError } = await admin.from('member_audit_logs').insert({
      organization_id: caller.organization_id, target_user_id: target.id, performed_by: caller.id, action: PAST[action].action,
    })
    if (logError) console.error('[manage-member] member_audit_logs:', logError.message)
  }
  await logActivity(admin, {
    organizationId: caller.organization_id, actorUserId: caller.id, action: `${isClient ? 'portal_user' : 'member'}.${PAST[action].action}`,
    targetType: isClient ? 'portal_user' : 'member', targetId: target.id, targetLabel: name, summary: `${isClient ? PAST[action].portal : PAST[action].member} : ${name}`,
  })
  return { status: 200, body: { success: true, erased: outcome === 'erased' } }
}

async function revokeAccess(admin: SupabaseClient, caller: CallerProfile, contactId: string, missionId: string | null): Promise<Result> {
  const { data, error } = await admin.from('client_portal_contacts').select('id, contact_name, client_org_id').eq('id', contactId).maybeSingle()
  if (error) throw new Error(`client_portal_contacts: ${error.message}`)
  const contact = data as { id: string; contact_name: string; client_org_id: string } | null
  if (!contact || !(await canManagePortalOrg(admin, caller, contact.client_org_id))) return refuse(403, 'Vous ne pouvez pas gérer cet accès.')
  const { data: count, error: revokeError } = await admin.rpc('revoke_portal_access', { p_contact: contact.id, p_cabinet: caller.organization_id, p_mission: missionId })
  if (revokeError) throw new Error(`revoke_portal_access: ${revokeError.message}`)
  if (!count) return refuse(409, 'Cette personne n\'a plus cet accès. Rechargez la page.')
  await logActivity(admin, {
    organizationId: caller.organization_id, actorUserId: caller.id, action: 'portal.access_revoked', targetType: 'portal_contact', targetId: contact.id,
    targetLabel: contact.contact_name, summary: `Accès au portail retiré : ${contact.contact_name}`, metadata: { mission_id: missionId, missions: count },
  })
  return { status: 200, body: { success: true } }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const reply = ({ status, body }: Result): Response =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return reply(refuse(auth.status, auth.message))
    if (auth.profile.role === 'client') return reply(refuse(403, 'Accès refusé'))

    const { action, target_user_id, contact_id, mission_id } = await req.json() as Payload
    if (action === 'revoke_access') {
      if (!contact_id) return reply(refuse(400, 'Personne à préciser'))
      return reply(await revokeAccess(admin, auth.profile, contact_id, mission_id ?? null))
    }
    const known = ACTIONS.find((a) => a === action)
    if (!known || !target_user_id) return reply(refuse(400, 'Action et compte à préciser'))
    return reply(await changeAccount(admin, auth.profile, known, target_user_id))
  } catch (err) {
    console.error('[manage-member]', err instanceof Error ? err.message : err)
    return reply(refuse(500, 'Erreur interne'))
  }
})
