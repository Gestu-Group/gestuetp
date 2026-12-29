// E-mails aux contacts du client. Aucun constat dans le message : il se lit dans
// l'application, après connexion.
import type { CabinetEmailBranding } from '../email-branding.ts'
import { type Email, type EmailContent, renderEmail } from './layout.ts'

export interface ClientMailContext {
  firstName: string
  missionName: string
  url: string
}

export interface ClientMailParts extends Pick<EmailContent, 'title' | 'body' | 'hint' | 'why'> {
  /** Objet, suivi du nom de la mission. */
  subject: string
  cta: string
  facts?: EmailContent['facts']
}

export function clientEmail(parts: ClientMailParts, ctx: ClientMailContext, branding: CabinetEmailBranding | null): Email {
  return renderEmail({
    ...parts,
    subject: `${parts.subject} : ${ctx.missionName}`,
    preview: parts.body.charAt(0).toUpperCase() + parts.body.slice(1),
    firstName: ctx.firstName,
    facts: [...(parts.facts ?? []), { label: 'Mission', value: ctx.missionName }],
    cta: { label: parts.cta, url: ctx.url },
  }, branding)
}
