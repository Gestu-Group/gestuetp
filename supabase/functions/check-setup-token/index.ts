import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { hashSetupToken } from '../_shared/setup-token.ts'

/**
 * Edge Function PUBLIQUE : check-setup-token
 *
 * Dit si un lien d'invitation ou de mot de passe oublié est encore valable, SANS le
 * consommer : les analyseurs de messagerie peuvent ouvrir la page avant la personne.
 *
 * L'adresse du compte et les critères ne sont donnés qu'au porteur d'un jeton valable, qui
 * peut déjà définir le mot de passe avec set-password-with-token. Jeton inconnu et compte
 * désactivé reçoivent la même réponse. Le jeton n'est jamais journalisé.
 */

/** Longueur d'un jeton de 256 bits en base64url. */
const TOKEN_LENGTH = 43
const CRITERIA = 'min_length, require_upper, require_lower, require_digit, require_symbol, min_unique, forbid_common, check_hibp, rotation_days, history_count'

interface TokenRow { user_id: string; purpose: 'invite' | 'reset'; expires_at: string; used_at: string | null }

function json(data: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const body = await req.json().catch(() => null) as { setup_token?: unknown } | null
    const raw = typeof body?.setup_token === 'string' ? body.setup_token.trim() : ''
    if (raw.length !== TOKEN_LENGTH) return json({ valid: false })

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: found, error: tokenError } = await admin.from('password_setup_tokens')
      .select('user_id, purpose, expires_at, used_at').eq('token_hash', await hashSetupToken(raw)).maybeSingle()
    if (tokenError) throw new Error(tokenError.message)
    const token = found as TokenRow | null
    if (!token) return json({ valid: false })

    const { data: account, error: userError } = await admin.from('users')
      .select('email, is_active').eq('id', token.user_id).maybeSingle()
    if (userError) throw new Error(userError.message)
    const user = account as { email: string; is_active: boolean } | null
    if (!user?.is_active) return json({ valid: false })

    if (token.used_at || new Date(token.expires_at).getTime() <= Date.now()) return json({ valid: false, purpose: token.purpose })

    const { data: policy, error: policyError } = await admin.from('platform_password_policy').select(CRITERIA).eq('id', 1).maybeSingle()
    // Sans les critères, la personne peut continuer : le serveur les vérifie à l'enregistrement.
    if (policyError) console.error('[check-setup-token] policy:', policyError.message)
    return json({ valid: true, purpose: token.purpose, email: user.email, policy: policy ?? null })
  } catch (err) {
    console.error('[check-setup-token] error:', err instanceof Error ? err.message : err)
    return json({ error: 'Vérification impossible pour le moment.' }, 503)
  }
})
