// Ce que reçoivent les contacts du client à propos des résultats et du rapport de l'audit.
import type { ClientMailParts } from './client-mail.ts'

export type ClientResultsMessage =
  | { kind: 'sent'; count: number; dueDate: string; note: string | null }
  | { kind: 'reminder'; dueDate: string | null }
  | { kind: 'kept' | 'reopened' | 'updated'; assessmentId: string; code: string }
  | { kind: 'report'; by: string | null }

interface Wording { title: string; body: string; parts: ClientMailParts }

const COMMON = {
  hint: 'Le détail se lit uniquement dans l\'application, après connexion.',
  why: 'Vous recevez cet e-mail car vous suivez cette mission pour votre organisation.',
}
const frenchDate = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export function clientResultsWording(m: ClientResultsMessage): Wording {
  switch (m.kind) {
    case 'sent': {
      const count = `${m.count} résultat${m.count > 1 ? 's' : ''}`
      return {
        title: 'Résultats de l\'audit à consulter',
        body: `${m.note ? `${m.note} ` : ''}${count} à lire. Vous pouvez faire vos observations jusqu'au ${frenchDate(m.dueDate)}.`,
        parts: {
          ...COMMON, subject: 'Résultats de l\'audit', title: 'Les résultats de l\'audit sont disponibles', cta: 'Lire les résultats',
          body: 'l\'équipe d\'audit vous a transmis ses résultats. Si l\'un d\'eux vous semble inexact, vous pouvez lui faire une observation. Vous n\'avez rien à faire sinon.',
          facts: [{ label: 'Observations', value: `Jusqu'au ${frenchDate(m.dueDate)}` }],
        },
      }
    }
    case 'reminder': {
      const until = m.dueDate ? ` jusqu'au ${frenchDate(m.dueDate)}` : ''
      return {
        title: 'Rappel : résultats de l\'audit',
        body: `Vous pouvez encore faire vos observations${until}. Vous n'avez rien à faire si les résultats vous conviennent.`,
        parts: {
          ...COMMON, subject: 'Rappel, résultats de l\'audit', title: 'Vos observations sont encore possibles', cta: 'Lire les résultats',
          body: `les résultats de l'audit sont disponibles. Vous pouvez encore faire vos observations${until}. Vous n'avez rien à faire si les résultats vous conviennent.`,
        },
      }
    }
    case 'kept':
      return {
        title: `Réponse à votre observation : ${m.code}`, body: 'L\'équipe d\'audit a examiné votre observation et maintient sa conclusion.',
        parts: {
          ...COMMON, subject: 'Réponse à votre observation', title: 'Votre observation a été examinée', cta: 'Lire la réponse',
          body: 'l\'équipe d\'audit a examiné votre observation. Sa réponse est disponible avec le résultat concerné.',
        },
      }
    case 'reopened':
      return {
        title: `Observation retenue : ${m.code}`, body: 'L\'équipe d\'audit revoit ce résultat. Vous serez prévenu dès qu\'il sera à jour.',
        parts: {
          ...COMMON, subject: 'Observation retenue', title: 'Votre observation est retenue', cta: 'Lire la réponse',
          body: 'l\'équipe d\'audit a retenu votre observation et revoit le résultat concerné. Vous serez prévenu dès qu\'il sera à jour.',
        },
      }
    case 'updated':
      return {
        title: `Résultat revu : ${m.code}`, body: 'L\'équipe d\'audit a terminé la correction demandée. Le résultat à jour est disponible.',
        parts: {
          ...COMMON, subject: 'Résultat revu', title: 'Un résultat a été revu', cta: 'Lire le résultat',
          body: 'l\'équipe d\'audit a revu un résultat à la suite de votre observation. La nouvelle version est disponible.',
        },
      }
    case 'report':
      return {
        title: 'Rapport final disponible', body: 'L\'audit est terminé. Vous pouvez télécharger le rapport final.',
        parts: {
          ...COMMON, subject: 'Rapport final', title: 'Votre rapport d\'audit est disponible', cta: 'Télécharger le rapport',
          body: 'l\'audit est terminé. Le rapport final est disponible dans votre espace.',
          ...(m.by ? { facts: [{ label: 'Remis par', value: m.by }] } : {}),
        },
      }
  }
}
