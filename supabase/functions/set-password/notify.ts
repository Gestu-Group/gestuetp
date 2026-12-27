import { sendEmail } from '../_shared/resend.ts'
import { buildEmailFrom, loadCabinetEmailBranding } from '../_shared/email-branding.ts'
import { passwordChangedTemplate } from '../_shared/email-templates/auth.ts'

/** Prévient la personne. Le mot de passe est déjà changé : un échec d'envoi est seulement journalisé. */
// deno-lint-ignore no-explicit-any
export async function notifyPasswordChanged(admin: any, email: string, firstName: string | null, organizationId: string | null): Promise<void> {
  try {
    const branding = organizationId ? await loadCabinetEmailBranding(admin, organizationId) : null
    const res = await sendEmail({
      to: email,
      subject: `Votre mot de passe a été changé (${branding?.cabinetName ?? 'Gëstu ETP'})`,
      html: passwordChangedTemplate({ firstName: firstName || email, branding }),
      from: buildEmailFrom(branding),
      replyTo: branding?.supportEmail ?? undefined,
    })
    if (res.error) console.warn('[set-password] e-mail:', res.error)
  } catch (err) {
    console.warn('[set-password] e-mail:', err instanceof Error ? err.message : err)
  }
}
