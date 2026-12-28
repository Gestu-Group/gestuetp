import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let out = 0
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return out === 0
}

/** Seule la tâche planifiée connaît ce secret. Absent de l'environnement : tout est refusé. */
export function isCronCall(req: Request, secretName: string): boolean {
  const received = req.headers.get('x-cron-secret')
  const expected = Deno.env.get(secretName)
  return !!received && !!expected && timingSafeEqual(received, expected)
}

/**
 * Réserve un rappel avant de l'envoyer : la contrainte unique de email_log empêche tout doublon,
 * même si deux passages se croisent. Renvoie faux si ce rappel est déjà parti.
 */
export async function claimReminder(admin: SupabaseClient, userId: string, type: string, relatedId: string): Promise<boolean> {
  const { error } = await admin.from('email_log').insert({ user_id: userId, type, related_id: relatedId })
  if (!error) return true
  if (error.code === '23505') return false
  throw new Error(`email_log: ${error.message}`)
}

/** Envoi en échec : libère la réservation pour réessayer au prochain passage. */
export async function releaseReminder(admin: SupabaseClient, userId: string, type: string, relatedId: string): Promise<void> {
  const { error } = await admin.from('email_log').delete().eq('user_id', userId).eq('type', type).eq('related_id', relatedId)
  if (error) console.error('[reminders] réservation non libérée:', error.message)
}

export async function recordResendId(admin: SupabaseClient, userId: string, type: string, relatedId: string, resendId: string | undefined): Promise<void> {
  if (!resendId) return
  const { error } = await admin.from('email_log').update({ resend_id: resendId }).eq('user_id', userId).eq('type', type).eq('related_id', relatedId)
  if (error) console.error('[reminders] identifiant d\'envoi non enregistré:', error.message)
}
