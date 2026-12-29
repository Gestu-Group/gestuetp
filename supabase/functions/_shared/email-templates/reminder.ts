// Relances graduées sur les documents attendus.
import type { CabinetEmailBranding } from '../email-branding.ts'
import { leElision } from '../vocab.ts'
import { type Email, type EmailContent, renderEmail } from './layout.ts'

export type Palier = 'j3' | 'j7' | 'j14'

export interface ReminderDocument {
  name: string
  controlCode: string | null
  /** Jours écoulés depuis l'échéance si elle est dépassée, sinon depuis la demande. */
  ageDays: number
  overdue: boolean
}

export interface ReminderContext {
  recipientFirstName: string
  /** Au moins un document. */
  documents: ReminderDocument[]
  missionName: string
  clientName: string
  uploadUrl: string
  unsubscribeUrl: string
  /** Vocabulaire de l'organisation émettrice. */
  auditorTerm: string
  missionTerm: string
}

const plural = (n: number, one: string, many: string): string => (n > 1 ? many : one)

function note(palier: Palier, ctx: ReminderContext): EmailContent['note'] {
  if (palier === 'j3') return undefined
  const tell = 'Indiquez-le depuis votre espace client'
  if (palier === 'j7') return { tone: 'warn', title: 'Un document n\'existe pas ?', text: `${tell} : l'équipe en tiendra compte.` }
  return {
    tone: 'alert', title: 'Dernier rappel automatique',
    text: `Sans réponse de votre part, ${leElision(ctx.auditorTerm)}${ctx.auditorTerm} pourra conclure que la preuve n'est pas disponible. Un document n'existe pas ? ${tell}.`,
  }
}

const age = (d: ReminderDocument): string =>
  `${d.overdue ? 'En retard de' : 'Demandé depuis'} ${d.ageDays} jour${d.ageDays > 1 ? 's' : ''}${d.controlCode ? `, contrôle ${d.controlCode}` : ''}`

export function reminderEmail(palier: Palier, ctx: ReminderContext, branding: CabinetEmailBranding | null): Email {
  const { documents: docs, missionTerm, missionName } = ctx
  const n = docs.length
  const late = docs.every((d) => d.overdue)
  const what = late ? plural(n, 'Un document en retard', `${n} documents en retard`) : plural(n, 'Un document attendu', `${n} documents attendus`)
  return renderEmail({
    subject: `${palier === 'j14' ? 'Dernier rappel, ' : ''}${palier === 'j14' ? what.charAt(0).toLowerCase() + what.slice(1) : what} : ${missionName}`,
    preview: docs.map((d) => d.name).join(', '),
    title: late
      ? plural(n, 'Un document est en retard', `${n} documents sont en retard`)
      : plural(n, 'Un document est attendu', `${n} documents sont attendus`),
    firstName: ctx.recipientFirstName,
    body: `${plural(n, 'ce document est attendu', 'ces documents sont attendus')} pour votre ${missionTerm} « ${missionName} ».`,
    facts: docs.map((d) => ({ label: age(d), value: d.name })),
    note: note(palier, ctx),
    cta: { label: plural(n, 'Envoyer le document', 'Envoyer les documents'), url: ctx.uploadUrl },
    hint: palier === 'j14' ? undefined : 'Envoi déjà prévu ? Vous n\'avez rien d\'autre à faire.',
    why: `Vous recevez cet e-mail car vous avez accès à « ${missionName} »${ctx.clientName ? ` (${ctx.clientName})` : ''}.`,
    unsubscribeUrl: ctx.unsubscribeUrl,
  }, branding)
}
