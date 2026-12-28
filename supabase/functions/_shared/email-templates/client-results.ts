// E-mail aux approbateurs du client : des résultats attendent leur décision.
// Aucun constat ni niveau dans le message : ils se lisent dans l'application, après connexion.
import type { CabinetEmailBranding } from '../email-branding.ts'
import { clientMailHtml, type ClientMailContext } from './client-mail.ts'

export type ClientResultsMessage = { kind: 'sent'; count: number } | { kind: 'returned'; assessmentId: string }

export function clientResultsSubject(message: ClientResultsMessage, missionName: string): string {
  return `${message.kind === 'sent' ? 'Résultats à valider' : 'Résultat à relire'} : ${missionName}`
}

function intro(message: ClientResultsMessage): string {
  if (message.kind === 'returned') return 'un résultat que vous aviez contesté vous est renvoyé. Il attend de nouveau votre décision.'
  return message.count > 1
    ? `${message.count} résultats vous ont été transmis. Vous pouvez valider ou contester chacun d'eux.`
    : "un résultat vous a été transmis. Vous pouvez le valider ou le contester."
}

export function clientResultsHtml(message: ClientResultsMessage, ctx: ClientMailContext, branding: CabinetEmailBranding | null): string {
  return clientMailHtml({
    subject: clientResultsSubject(message, ctx.missionName),
    intro: intro(message),
    hint: "Les résultats se trouvent dans l'onglet « Résultats ».",
    why: 'Vous recevez cet e-mail car vous êtes approbateur de cette mission.',
  }, ctx, branding)
}
