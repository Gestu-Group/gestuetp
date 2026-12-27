/**
 * Appels à Supabase Auth faits AU NOM de la personne, pour changer son propre mot de passe.
 */
export type PasswordCheck = 'valid' | 'invalid' | 'unavailable'

const authUrl = (path: string): string => `${Deno.env.get('SUPABASE_URL')}/auth/v1/${path}`
const authHeaders = (token?: string): Record<string, string> => ({
  'Content-Type': 'application/json',
  apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
})

/** Vérifie le mot de passe actuel. La session ouverte par cette vérification est refermée aussitôt. */
export async function checkCurrentPassword(email: string, password: string): Promise<PasswordCheck> {
  try {
    const res = await fetch(authUrl('token?grant_type=password'), {
      method: 'POST', headers: authHeaders(), body: JSON.stringify({ email, password }),
    })
    const data = await res.json().catch(() => null) as { access_token?: string; error_code?: string } | null
    if (res.ok && data?.access_token) {
      await fetch(authUrl('logout?scope=local'), { method: 'POST', headers: authHeaders(data.access_token) })
        .then((r) => r.body?.cancel())
        .catch((e: unknown) => console.warn('[own-password] logout:', e instanceof Error ? e.message : e))
      return 'valid'
    }
    if (res.status === 400 && (!data?.error_code || data.error_code === 'invalid_credentials')) return 'invalid'
    console.error('[own-password] check:', res.status, data?.error_code ?? '')
    return 'unavailable'
  } catch (e) {
    console.error('[own-password] check:', e instanceof Error ? e.message : e)
    return 'unavailable'
  }
}

/**
 * Pose le mot de passe avec la session de la personne : Supabase garde cette session et ferme les
 * autres. L'API d'administration, elle, les ferme toutes. Faux si Supabase refuse : à l'appelant de se replier.
 */
export async function updateOwnPassword(token: string, password: string, currentPassword: string): Promise<boolean> {
  try {
    const res = await fetch(authUrl('user'), {
      method: 'PUT', headers: authHeaders(token), body: JSON.stringify({ password, current_password: currentPassword }),
    })
    if (!res.ok) console.warn('[own-password] update:', res.status)
    await res.body?.cancel()
    return res.ok
  } catch (e) {
    console.warn('[own-password] update:', e instanceof Error ? e.message : e)
    return false
  }
}
