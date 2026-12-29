import { hashSetupToken } from '../_shared/setup-token.ts'

/** Longueur d'un jeton de 256 bits en base64url. */
const TOKEN_LENGTH = 43
const CRITERIA = 'min_length, require_upper, require_lower, require_digit, require_symbol, min_unique, forbid_common, check_hibp, rotation_days, history_count'

interface TokenRow { user_id: string; purpose: 'invite' | 'reset'; expires_at: string; used_at: string | null }

/**
 * Dit si un lien d'invitation ou d'oubli est encore valable, SANS le consommer : les
 * analyseurs de messagerie peuvent ouvrir la page avant la personne.
 *
 * L'adresse du compte et les critères ne sont donnés qu'au porteur d'un jeton valable, qui
 * peut déjà définir le mot de passe. Jeton inconnu et compte désactivé reçoivent la même
 * réponse. Lève une erreur si la base ne répond pas : une panne n'est pas un lien expiré.
 */
// deno-lint-ignore no-explicit-any
export async function checkSetupToken(admin: any, raw: string): Promise<Record<string, unknown>> {
  if (raw.length !== TOKEN_LENGTH) return { valid: false }

  const { data: found, error: tokenError } = await admin.from('password_setup_tokens')
    .select('user_id, purpose, expires_at, used_at').eq('token_hash', await hashSetupToken(raw)).maybeSingle()
  if (tokenError) throw new Error(tokenError.message)
  const token = found as TokenRow | null
  if (!token) return { valid: false }

  const { data: account, error: userError } = await admin.from('users')
    .select('email, is_active').eq('id', token.user_id).maybeSingle()
  if (userError) throw new Error(userError.message)
  const user = account as { email: string; is_active: boolean } | null
  if (!user?.is_active) return { valid: false }

  if (token.used_at || new Date(token.expires_at).getTime() <= Date.now()) return { valid: false, purpose: token.purpose }

  const { data: policy, error: policyError } = await admin.from('platform_password_policy').select(CRITERIA).eq('id', 1).maybeSingle()
  // Sans les critères, la personne peut continuer : le serveur les vérifie à l'enregistrement.
  if (policyError) console.error('[set-password-with-token] policy:', policyError.message)
  return { valid: true, purpose: token.purpose, email: user.email, policy: policy ?? null }
}
