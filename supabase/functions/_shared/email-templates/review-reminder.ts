// Rappels de revue périodique, pour les personnes qui supervisent un assujetti.
import type { CabinetEmailBranding } from '../email-branding.ts'
import { type Email, longDate, renderEmail } from './layout.ts'

export type ReviewPalier = 'j30' | 'j7' | 'due'

export interface ReviewReminderContext {
  recipientFirstName: string
  assujettiName: string
  frameworkName: string
  dueDate: string // ISO date
  daysUntil: number // négatif si en retard
  reviewUrl: string
  unsubscribeUrl: string
}

/** Libellé court du palier pour la notification in-app. */
export function reviewInAppLabel(palier: ReviewPalier): string {
  if (palier === 'due') return 'Revue de conformité en retard'
  if (palier === 'j7') return 'Revue de conformité imminente'
  return 'Revue de conformité à préparer'
}

const days = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`

function wording(palier: ReviewPalier, daysUntil: number): { subject: string; title: string; body: string } {
  if (palier === 'due') {
    const late = -daysUntil
    return {
      subject: 'Revue en retard', title: late > 0 ? `Une revue est en retard de ${days(late)}` : 'Une revue arrive à échéance aujourd\'hui',
      body: 'la revue périodique de cet assujetti est à lancer dès que possible.',
    }
  }
  return {
    subject: palier === 'j7' ? 'Revue à lancer' : 'Revue à préparer',
    title: daysUntil > 0 ? `Une revue est à lancer sous ${days(daysUntil)}` : 'Une revue est à lancer aujourd\'hui',
    body: 'la revue périodique de cet assujetti arrive à échéance.',
  }
}

export function reviewReminderEmail(palier: ReviewPalier, ctx: ReviewReminderContext, branding: CabinetEmailBranding | null): Email {
  const { subject, title, body } = wording(palier, ctx.daysUntil)
  return renderEmail({
    subject: `${subject} : ${ctx.assujettiName}`,
    preview: `${ctx.frameworkName}, échéance le ${longDate(ctx.dueDate)}.`,
    title, body, firstName: ctx.recipientFirstName,
    facts: [
      { label: 'Assujetti', value: ctx.assujettiName },
      { label: 'Référentiel', value: ctx.frameworkName },
      { label: 'Échéance', value: longDate(ctx.dueDate) },
    ],
    cta: { label: 'Préparer la revue', url: ctx.reviewUrl },
    why: 'Vous recevez cet e-mail car vous supervisez cet assujetti.',
    unsubscribeUrl: ctx.unsubscribeUrl,
  }, branding)
}
