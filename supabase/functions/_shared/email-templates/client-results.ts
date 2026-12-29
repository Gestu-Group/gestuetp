// E-mail aux approbateurs du client : des résultats attendent leur décision.
import type { ClientMailParts } from './client-mail.ts'

export type ClientResultsMessage = { kind: 'sent'; count: number } | { kind: 'returned'; assessmentId: string }

const COMMON = {
  hint: 'Le détail se lit uniquement dans l\'application, après connexion.',
  why: 'Vous recevez cet e-mail car vous êtes approbateur de cette mission.',
}

export function clientResultsParts(message: ClientResultsMessage): ClientMailParts {
  if (message.kind === 'returned') {
    return {
      ...COMMON, subject: 'Résultat à relire', title: 'Un résultat vous est renvoyé', cta: 'Relire le résultat',
      body: 'un résultat que vous aviez contesté attend de nouveau votre décision.',
    }
  }
  const many = message.count > 1
  return {
    ...COMMON, subject: many ? `${message.count} résultats à valider` : 'Un résultat à valider',
    title: many ? `${message.count} résultats attendent votre décision` : 'Un résultat attend votre décision',
    cta: many ? 'Examiner les résultats' : 'Examiner le résultat',
    body: many
      ? 'l\'équipe d\'audit vous a transmis ses résultats. Vous pouvez valider ou contester chacun d\'eux.'
      : 'l\'équipe d\'audit vous a transmis un résultat. Vous pouvez le valider ou le contester.',
  }
}
