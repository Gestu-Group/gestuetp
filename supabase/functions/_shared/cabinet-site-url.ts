/**
 * Résout l'URL de base d'onboarding pour un cabinet : son domaine marque blanche
 * vérifié si la marque blanche est active, sinon le domaine générique.
 *
 * Utilisé par les edges qui envoient des liens set-password / recovery à des
 * comptes rattachés à un cabinet, pour que l'utilisateur atterrisse sur SON
 * portail brandé (et non sur app.gestugroup.com).
 *
 * N'utilise le domaine cabinet que si le flag white_label_branding est actif ET
 * qu'un domaine cabinet_domains est vérifié — sinon le middleware redirigerait
 * ce domaine vers app.gestugroup.com. Toute erreur retombe sur le fallback.
 */

/**
 * Un domaine enregistré peut être servi par un autre environnement (base de test et site de
 * production, par exemple) : le site le redirige alors vers son adresse principale, où le jeton
 * n'existe pas. Sans réponse, on préfère l'adresse générale : elle mène toujours au bon endroit.
 */
async function servedElsewhere(hostname: string): Promise<boolean> {
  try {
    const res = await fetch(`https://${hostname}/set-password`, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(6000) })
    const target = res.headers.get('location')
    if (res.status < 300 || res.status > 399 || !target) return false
    const host = new URL(target, `https://${hostname}`).hostname
    // vercel.com : connexion demandée pour ouvrir un site de test.
    return host !== hostname && host !== 'vercel.com'
  } catch {
    return true
  }
}

// deno-lint-ignore no-explicit-any
export async function resolveCabinetSiteUrl(admin: any, organizationId: string): Promise<string> {
  const fallback = Deno.env.get('SITE_URL') ?? 'https://app.gestugroup.com'
  if (!organizationId) return fallback
  try {
    const { data: flag } = await admin
      .from('feature_flags')
      .select('id, is_globally_enabled')
      .eq('slug', 'white_label_branding')
      .maybeSingle()
    if (!flag) return fallback
    const f = flag as { id: string; is_globally_enabled: boolean }

    const { data: override } = await admin
      .from('feature_flag_overrides')
      .select('enabled')
      .eq('flag_id', f.id)
      .eq('organization_id', organizationId)
      .maybeSingle()
    const enabled = override ? (override as { enabled: boolean }).enabled : f.is_globally_enabled
    if (!enabled) return fallback

    const { data: dom } = await admin
      .from('cabinet_domains')
      .select('hostname')
      .eq('cabinet_id', organizationId)
      .eq('is_verified', true)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()
    const hostname = (dom as { hostname: string } | null)?.hostname
    if (hostname && await servedElsewhere(hostname)) {
      console.warn('[cabinet-site-url] domaine non confirmé pour cet environnement:', hostname)
      return fallback
    }
    if (hostname) return `https://${hostname}`
  } catch (err) {
    console.warn('[cabinet-site-url] résolution impossible:', err instanceof Error ? err.message : err)
  }
  return fallback
}
