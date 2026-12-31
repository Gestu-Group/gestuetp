import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { logActivity } from '../_shared/audit-log.ts'
import { isOrgShared } from '../_shared/org-links.ts'

type ClientLife = 'archive' | 'restore' | 'delete'
interface Result { status: number; body: Record<string, unknown> }

const DONE: Record<ClientLife, { action: string; label: string }> = {
  archive: { action: 'client.archived', label: 'Client archivé' },
  restore: { action: 'client.restored', label: 'Client rétabli' },
  delete: { action: 'client.deleted', label: 'Client supprimé' },
}
const REFUSALS: Record<string, { status: number; error: string }> = {
  missing: { status: 404, error: 'Client introuvable' },
  open_missions: { status: 409, error: 'Ce client a une mission en cours. Clôturez-la avant de l\'archiver.' },
  missions: { status: 409, error: 'Ce client a au moins une mission : il ne peut pas être supprimé. Vous pouvez l\'archiver.' },
}

export const isClientLife = (v: unknown): v is ClientLife => typeof v === 'string' && v in DONE

export async function changeClientLife(
  admin: SupabaseClient, caller: { id: string; organization_id: string }, fiche: { id: string; client_org_id: string | null }, action: ClientLife,
): Promise<Result> {
  // Lu avant : la suppression efface l'organisation.
  const { data: org } = fiche.client_org_id
    ? await admin.from('organizations').select('name').eq('id', fiche.client_org_id).maybeSingle()
    : { data: null }
  const { data, error } = action === 'delete'
    ? await admin.rpc('delete_client', { p_fiche: fiche.id, p_shared: fiche.client_org_id ? await isOrgShared(admin, fiche.client_org_id, caller.organization_id) : false })
    : await admin.rpc('archive_client', { p_fiche: fiche.id, p_actor: caller.id, p_archive: action === 'archive' })
  if (error?.message.startsWith('Quota')) return { status: 409, body: { error: error.message.replace('Désactivez', 'Archivez') } }
  if (error) throw new Error(`${action}_client: ${error.message}`)
  if (data !== 'ok') {
    const refusal = REFUSALS[String(data)] ?? { status: 500, error: 'Le client n\'a pas été modifié.' }
    return { status: refusal.status, body: { error: refusal.error } }
  }
  const name = (org as { name: string } | null)?.name ?? null
  await logActivity(admin, {
    organizationId: caller.organization_id, actorUserId: caller.id, action: DONE[action].action, targetType: 'client', targetId: fiche.id,
    targetLabel: name, summary: name ? `${DONE[action].label} : ${name}` : DONE[action].label,
  })
  return { status: 200, body: { ok: true } }
}
