import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { isEmailLinkSession, mfaRefusal } from '../_shared/mfa.ts'
import { setUserPassword } from '../_shared/set-user-password.ts'
import { checkCurrentPassword, updateOwnPassword } from '../_shared/own-password.ts'
import { notifyPasswordChanged } from './notify.ts'

/**
 * Edge Function : set-password
 *
 * Point de passage pour poser/changer le mot de passe de SON PROPRE compte
 * (session standard ou recovery en AAL1). Valide contre la politique plateforme
 * (longueur, complexité, interdits, HIBP, historique) via le helper partagé
 * setUserPassword, puis pose le mot de passe.
 *
 * Le mot de passe actuel est exigé, sauf si la session vient d'un lien reçu par e-mail
 * (invitation, mot de passe oublié). Un ordinateur resté ouvert ne suffit donc pas.
 */

function json(data: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  try {
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '').trim()
    if (!token) return json({ error: 'Non autorisé' }, 401)

    const { data: { user }, error: authError } = await admin.auth.getUser(token)
    if (authError || !user) return json({ error: 'Non autorisé' }, 401)

    // Un compte protégé par un second facteur ne change pas son mot de passe sans lui, sauf depuis
    // un lien reçu par e-mail. Sans facteur enregistré, c'est une première connexion.
    const hasFactor = (user.factors ?? []).some((f) => f.status === 'verified')
    const fromEmailLink = isEmailLinkSession(token)
    if (hasFactor && !fromEmailLink) {
      const mfaDenied = mfaRefusal(token, corsHeaders)
      if (mfaDenied) return mfaDenied
    }

    const body = await req.json().catch(() => null) as { password?: unknown; current_password?: unknown } | null
    const password = body?.password
    if (!password || typeof password !== 'string') return json({ error: 'Mot de passe requis' }, 400)

    const current = body?.current_password
    if (!fromEmailLink) {
      if (!current || typeof current !== 'string') return json({ error: 'Saisissez votre mot de passe actuel.' }, 400)
      const check = await checkCurrentPassword(user.email ?? '', current)
      if (check === 'invalid') return json({ error: 'Le mot de passe actuel est incorrect.' }, 400)
      if (check === 'unavailable') return json({ error: 'Vérification impossible pour le moment. Réessayez dans quelques minutes.' }, 503)
    }

    const { data: profile } = await admin.from('users').select('id, first_name, organization_id').eq('auth_id', user.id).single()
    const me = profile as { id: string; first_name: string | null; organization_id: string | null } | null

    const keepSession = typeof current === 'string' && !fromEmailLink
      ? () => updateOwnPassword(token, password, current)
      : undefined
    const res = await setUserPassword(admin, user.id, me?.id ?? null, password, keepSession)
    if (!res.ok) return json({ error: res.error ?? 'Mot de passe refusé', rules: res.rules ?? [] }, res.status ?? 400)

    if (user.email) await notifyPasswordChanged(admin, user.email, me?.first_name ?? null, me?.organization_id ?? null)
    return json({ ok: true, session_kept: res.sessionKept ?? false }, 200)
  } catch (err) {
    console.error('[set-password] error:', err instanceof Error ? err.message : err)
    return json({ error: 'Erreur interne' }, 500)
  }
})
