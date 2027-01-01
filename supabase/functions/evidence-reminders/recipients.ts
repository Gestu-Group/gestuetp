import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export interface Recipient {
  id: string
  first_name: string | null
  email: string
  email_preferences: { reminders_enabled: boolean; unsubscribe_token: string } | null
}

const COLUMNS = 'id, first_name, email, email_preferences(reminders_enabled, unsubscribe_token)'

/**
 * Contacts invités sur la mission avec le droit de déposer (contributeur ou approbateur).
 * À défaut, et seulement si `fallback`, le plus ancien compte actif de l'organisation cliente : une seule personne, jamais toute l'équipe.
 */
export async function findRecipients(
  admin: SupabaseClient,
  missionId: string,
  clientOrgId: string,
  fallback = true,
): Promise<Recipient[]> {
  const { data, error } = await admin
    .from('client_mission_access')
    .select(`client_portal_contacts!inner(client_org_id, users!inner(is_active, ${COLUMNS}))`)
    .eq('mission_id', missionId)
    .in('permission', ['contributor', 'approver'])
    .eq('client_portal_contacts.client_org_id', clientOrgId)
    .eq('client_portal_contacts.users.is_active', true)
  if (error) throw new Error(`contacts: ${error.message}`)
  // Relations imbriquées non typées : forme fixée par le select ci-dessus.
  const contacts = (data ?? []) as unknown as { client_portal_contacts: { users: Recipient } }[]
  const byId = new Map(contacts.map((c) => [c.client_portal_contacts.users.id, c.client_portal_contacts.users]))
  if (byId.size > 0 || !fallback) return [...byId.values()]

  const { data: members, error: membersError } = await admin
    .from('users').select(COLUMNS).eq('organization_id', clientOrgId).eq('is_active', true)
    .order('created_at').limit(1)
  if (membersError) throw new Error(`membres: ${membersError.message}`)
  return (members ?? []) as unknown as Recipient[]
}
