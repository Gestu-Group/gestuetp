import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { ACTION_ROLES } from './client-actions.ts'
import { emailContacts, findMissionContacts } from './client-approvers.ts'
import { clientMailHtml } from './email-templates/client-mail.ts'
import { notifyMany } from './notify.ts'

/** Documents, questionnaire et entretiens : ce qu'on envoie aux contacts du client. */

/** Délai laissé au client pour envoyer un document, en jours, si l'équipe n'en choisit pas un autre. */
export const DEFAULT_DOCUMENT_DAYS = 15
export const MAX_DOCUMENT_DAYS = 90

export function dueIn(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
}

export const frenchDate = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export type ExchangeMessage =
  | { kind: 'documents'; count: number; dueDate: string }
  | { kind: 'reissued'; name: string; comment: string }
  | { kind: 'questionnaire'; dueDate: string | null }
  | { kind: 'interviews_planned'; count: number; from: string }
  | { kind: 'interview_scheduled' | 'interview_updated' | 'interview_postponed' | 'interview_cancelled' | 'interview_kept'; title: string; when: string }

function wording(m: ExchangeMessage): { title: string; body: string; intro: string } {
  switch (m.kind) {
    case 'documents': {
      const many = m.count > 1
      return {
        title: many ? 'Documents à envoyer' : 'Document à envoyer',
        body: `${m.count} document${many ? 's sont demandés' : ' est demandé'}, avant le ${frenchDate(m.dueDate)}.`,
        intro: `l'équipe d'audit vous demande ${m.count} document${many ? 's' : ''}, à envoyer avant le ${frenchDate(m.dueDate)}.`,
      }
    }
    case 'reissued':
      return {
        title: `Document à renvoyer : ${m.name}`, body: m.comment,
        intro: "l'équipe d'audit revient vers vous pour un document. Lisez son message, puis envoyez le document attendu.",
      }
    case 'questionnaire': {
      const due = m.dueDate ? ` avant le ${frenchDate(m.dueDate)}` : ''
      return {
        title: 'Questionnaire à remplir', body: `Un questionnaire attend vos réponses${due}.`,
        intro: `un questionnaire attend vos réponses${due}. Vous pouvez le remplir en plusieurs fois.`,
      }
    }
    case 'interviews_planned':
      return {
        title: 'Entretiens prévus', body: `${m.count} entretiens sont prévus à partir du ${frenchDate(m.from)}.`,
        intro: `${m.count} entretiens sont prévus à partir du ${frenchDate(m.from)}.`,
      }
    case 'interview_scheduled':
      return { title: `Entretien prévu : ${m.title}`, body: m.when, intro: `un entretien est prévu ${m.when}.` }
    case 'interview_updated':
      return { title: `Entretien modifié : ${m.title}`, body: `Nouvel horaire ou lieu : ${m.when}.`, intro: `un entretien a été modifié. Il est maintenant prévu ${m.when}.` }
    case 'interview_postponed':
      return { title: `Entretien reporté : ${m.title}`, body: `Il était prévu ${m.when}. L'équipe vous proposera une autre date.`, intro: `l'entretien prévu ${m.when} est reporté. L'équipe d'audit vous proposera une autre date.` }
    case 'interview_kept':
      return { title: `Horaire maintenu : ${m.title}`, body: `L'entretien reste prévu ${m.when}.`, intro: `l'équipe d'audit a lu votre demande. L'entretien reste prévu ${m.when}.` }
    case 'interview_cancelled':
      return { title: `Entretien annulé : ${m.title}`, body: `Il était prévu ${m.when}.`, intro: `l'entretien prévu ${m.when} est annulé.` }
  }
}

/** Rubrique de l'onglet « Échanges » ouverte par le lien (reprise par exchangeSections.ts). */
const section = (kind: ExchangeMessage['kind']): string =>
  kind === 'questionnaire' ? 'questionnaire' : kind.startsWith('interview') ? 'entretiens' : 'documents'

/** Empreinte courte : un avis identique ne part qu'une fois par jour, un nouvel horaire ou une nouvelle date part toujours. */
async function fingerprint(text: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return Array.from(hash.slice(0, 4), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Prévient les contacts qui répondent pour cette mission. Ne jette jamais : l'action est déjà faite. */
export async function informClientOfExchange(
  admin: SupabaseClient, mission: { id: string; name: string; cabinet_id: string; client_id: string | null }, message: ExchangeMessage,
): Promise<void> {
  try {
    if (!mission.client_id) return
    const target = { ...mission, client_id: mission.client_id }
    const people = await findMissionContacts(admin, target, ACTION_ROLES)
    if (people.length === 0) return
    const path = `/client/missions/${mission.id}?onglet=echanges&rubrique=${section(message.kind)}`
    const { title, body, intro } = wording(message)
    await notifyMany(admin, people.map((p) => p.id), { type: 'invitation', title, body, link: path, metadata: { mission_id: mission.id } })
    const subject = `Échanges : ${mission.name}`
    await emailContacts(admin, target, people, {
      logType: `client_exchange_${message.kind}_${await fingerprint(message.kind.startsWith('interview') ? title + intro : intro)}`, path, subject,
      html: (ctx, branding) => clientMailHtml({
        subject, intro,
        hint: "Tout se trouve dans l'onglet « Échanges ».",
        why: 'Vous recevez cet e-mail car vous répondez pour votre organisation dans cette mission.',
      }, ctx, branding),
    })
  } catch (err) {
    console.error('[client-exchanges]', err instanceof Error ? err.message : err)
  }
}
