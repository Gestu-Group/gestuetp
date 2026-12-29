import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { personName } from './client-actions.ts'

/** Nom de la personne qui invite, pour l'e-mail. Sans lui, l'invitation part quand même. */
export async function inviterName(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await admin.from('users').select('first_name, last_name').eq('id', userId).maybeSingle()
  if (error) console.error('[inviter]', error.message)
  return personName(data)
}
