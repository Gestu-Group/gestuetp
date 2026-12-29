// deno-lint-ignore-file no-explicit-any

/**
 * Branding email pour la marque blanche cabinet.
 *
 * Logique de résolution :
 *   1. Si le flag white_label_branding est OFF pour le cabinet → marque Gëstu
 *   2. Sinon, si organization_branding existe → branding cabinet (logos, couleurs, signature)
 *   3. Flag ON mais aucune marque configurée → marque Gëstu
 *   4. Tous les champs sont nullable : on tombe toujours en fallback Gëstu propre
 *
 * Sécurité : tous les champs sont échappés par renderEmail() avant
 * inclusion dans le HTML email - la table organization_branding peut contenir
 * des chaînes saisies par le super-admin, donc on ne fait jamais confiance.
 */

export interface CabinetEmailBranding {
  cabinetName: string
  logoLightUrl: string | null
  primaryColor: string
  supportEmail: string | null
  emailFromName: string | null
  footerText: string | null
}

const DEFAULT_PRIMARY = '#1B4332'

/**
 * Charge le branding email du cabinet, ou retourne null si white_label_branding
 * est OFF pour ce cabinet (l'e-mail part alors à la marque Gëstu).
 */
export async function loadCabinetEmailBranding(
  admin: any,
  cabinetId: string,
): Promise<CabinetEmailBranding | null> {
  if (!cabinetId) return null

  // 1. Le flag doit être ON pour ce cabinet
  const { data: flag } = await admin
    .from('feature_flags')
    .select('id, is_globally_enabled')
    .eq('slug', 'white_label_branding')
    .maybeSingle()
  if (!flag) return null
  const f = flag as { id: string; is_globally_enabled: boolean }

  const { data: override } = await admin
    .from('feature_flag_overrides')
    .select('enabled')
    .eq('flag_id', f.id)
    .eq('organization_id', cabinetId)
    .maybeSingle()
  const o = override as { enabled: boolean } | null
  const enabled = o?.enabled ?? f.is_globally_enabled
  if (!enabled) return null

  // 2. Charger organization_branding + nom du cabinet
  const [{ data: branding }, { data: org }] = await Promise.all([
    admin
      .from('organization_branding')
      .select('logo_light_url, primary_color, support_email, email_from_name, footer_text')
      .eq('organization_id', cabinetId)
      .maybeSingle(),
    admin
      .from('organizations')
      .select('id, name')
      .eq('id', cabinetId)
      .single(),
  ])

  const o2 = org as { id: string; name: string } | null
  // Sans marque configurée, un en-tête au seul nom de l'organisation n'apporte rien : marque Gëstu.
  if (!o2 || !branding) return null

  const b = branding as {
    logo_light_url: string | null
    primary_color: string | null
    support_email: string | null
    email_from_name: string | null
    footer_text: string | null
  }

  return {
    cabinetName: o2.name,
    logoLightUrl: b.logo_light_url ?? null,
    primaryColor: b.primary_color ?? DEFAULT_PRIMARY,
    supportEmail: b.support_email ?? null,
    emailFromName: b.email_from_name ?? null,
    footerText: b.footer_text ?? null,
  }
}

/**
 * Calcule le from-name à utiliser dans l'enveloppe Resend.
 *  - Si branding.emailFromName défini → "Audit&Co Sénégal via Gëstu <noreply@gestugroup.com>"
 *  - Marque sans nom d'expéditeur → « Nom du cabinet via Gëstu », comme l'en-tête du message
 *  - Pas de marque → défaut Resend (marque plateforme via platformBrand())
 */
export function buildEmailFrom(branding: CabinetEmailBranding | null): string | undefined {
  if (!branding) return undefined
  const sender = Deno.env.get('RESEND_FROM_EMAIL_ADDRESS') ?? 'noreply@gestugroup.com'
  // Quote le display name si caractères spéciaux
  const name = branding.emailFromName?.trim() || `${branding.cabinetName} via Gëstu`
  const safeName = name.replace(/[\r\n]+/g, ' ').replace(/[\\"]/g, '\\$&')
  return `"${safeName}" <${sender}>`
}
