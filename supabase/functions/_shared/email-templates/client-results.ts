// E-mail aux approbateurs du client : des résultats attendent leur décision.
// Aucun constat ni niveau dans le message : ils se lisent dans l'application, après connexion.
import { type CabinetEmailBranding, defaultBranding, renderEmailHeader } from '../email-branding.ts'
import { escapeHtml } from './reminder.ts'

export type ClientResultsMessage = { kind: 'sent'; count: number } | { kind: 'returned'; assessmentId: string }

export interface ClientResultsContext {
  firstName: string
  missionName: string
  url: string
}

export function clientResultsSubject(message: ClientResultsMessage, missionName: string): string {
  return `${message.kind === 'sent' ? 'Résultats à valider' : 'Résultat à relire'} : ${missionName}`
}

function intro(message: ClientResultsMessage): string {
  if (message.kind === 'returned') return 'un résultat que vous aviez contesté vous est renvoyé. Il attend de nouveau votre décision.'
  return message.count > 1
    ? `${message.count} résultats vous ont été transmis. Vous pouvez valider ou contester chacun d'eux.`
    : "un résultat vous a été transmis. Vous pouvez le valider ou le contester."
}

export function clientResultsHtml(message: ClientResultsMessage, ctx: ClientResultsContext, branding: CabinetEmailBranding | null): string {
  const brand = branding ?? defaultBranding()
  const primary = escapeHtml(brand.primaryColor)
  const mission = escapeHtml(ctx.missionName)
  const name = ctx.firstName.trim()
  const support = brand.supportEmail
    ? `<p style="margin:0 0 6px;">Pour toute question : <a href="mailto:${escapeHtml(brand.supportEmail)}" style="color:${primary};">${escapeHtml(brand.supportEmail)}</a></p>`
    : ''
  const footer = brand.footerText ? `<p style="margin:0 0 6px;">${escapeHtml(brand.footerText)}</p>` : ''
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtml(clientResultsSubject(message, ctx.missionName))}</title></head>
<body style="margin:0; padding:0; background:#FAFAF8; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; color:#1A1A1A;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FAFAF8;"><tr><td align="center" style="padding:32px 12px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="background:white; border-radius:14px; overflow:hidden; width:100%; max-width:600px;">
      ${renderEmailHeader(brand)}
      <tr><td style="padding:28px; font-size:15px; line-height:1.6; color:#374151;">
        <p style="margin:0 0 16px;">Bonjour${name ? ` ${escapeHtml(name)}` : ''}, ${escapeHtml(intro(message))}</p>
        <p style="margin:0 0 20px;">Mission : <b style="color:#1A1A1A;">${mission}</b></p>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:${primary}; border-radius:8px;">
          <a href="${escapeHtml(ctx.url)}" style="display:inline-block; padding:12px 20px; color:#FFFFFF; font-weight:700; font-size:14px; text-decoration:none;">Ouvrir la mission</a>
        </td></tr></table>
        <p style="margin:20px 0 0;">Les résultats se trouvent dans l'onglet « Résultats ».</p>
      </td></tr>
      <tr><td style="background:#FAFAF8; border-top:1px solid #E5E7EB; padding:18px 28px; font-size:12px; color:#626A78; line-height:1.55;">
        <p style="margin:0 0 6px;">Vous recevez cet e-mail car vous êtes approbateur de cette mission.</p>
        ${support}${footer}
        <p style="margin:0;">${escapeHtml(brand.cabinetName)}</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`
}
