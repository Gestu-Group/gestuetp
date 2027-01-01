import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { ACTION_ROLES } from './client-actions.ts'
import { emailContacts, findMissionContacts } from './client-approvers.ts'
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
  | { kind: 'documents_reminder'; count: number; dueDate: string | null }
  | { kind: 'reissued'; name: string; comment: string }
  | { kind: 'questionnaire'; dueDate: string | null }
  | { kind: 'interviews_planned'; count: number; from: string }
  | { kind: 'interview_scheduled' | 'interview_updated' | 'interview_postponed' | 'interview_cancelled' | 'interview_kept'; title: string; when: string }

interface Wording {
  title: string
  body: string
  intro: string
  mail: { subject: string; title: string; cta: string; facts?: { label: string; value: string }[] }
}

/** « le 14 janvier 2027 à 10 h » devient « 14 janvier 2027 à 10 h » dans l'encadré. */
const interviewFacts = (m: { title: string; when: string }): { label: string; value: string }[] => [
  { label: 'Quand', value: m.when.replace(/^le /, '') }, { label: 'Sujet', value: m.title },
]
const INTERVIEW = { cta: 'Voir l\'entretien' }

function wording(m: ExchangeMessage): Wording {
  switch (m.kind) {
    case 'documents': {
      const many = m.count > 1
      return {
        title: many ? 'Documents à envoyer' : 'Document à envoyer',
        body: `${m.count} document${many ? 's sont demandés' : ' est demandé'}, avant le ${frenchDate(m.dueDate)}.`,
        intro: `l'équipe d'audit vous demande ${m.count} document${many ? 's' : ''}, à envoyer avant le ${frenchDate(m.dueDate)}.`,
        mail: many
          ? { subject: `${m.count} documents à envoyer`, title: `${m.count} documents sont demandés`, cta: 'Envoyer les documents' }
          : { subject: 'Un document à envoyer', title: 'Un document est demandé', cta: 'Envoyer le document' },
      }
    }
    case 'documents_reminder': {
      const many = m.count > 1
      const late = m.dueDate !== null && m.dueDate < dueIn(0)
      const due = m.dueDate ? (late ? ` depuis le ${frenchDate(m.dueDate)}` : ` avant le ${frenchDate(m.dueDate)}`) : ''
      return {
        title: many ? 'Rappel : documents attendus' : 'Rappel : document attendu',
        body: `${m.count} document${many ? 's sont attendus' : ' est attendu'}${due}.`,
        intro: `l'équipe d'audit attend ${m.count} document${many ? 's' : ''}${due}. Si vous n'en disposez pas, signalez-le dans votre espace.`,
        mail: { subject: many ? 'Rappel : documents attendus' : 'Rappel : document attendu', title: many ? 'Des documents sont attendus' : 'Un document est attendu', cta: many ? 'Envoyer les documents' : 'Envoyer le document' },
      }
    }
    case 'reissued':
      return {
        title: `Document à renvoyer : ${m.name}`, body: m.comment,
        intro: "l'équipe d'audit revient vers vous pour un document. Lisez son message, puis envoyez le document attendu.",
        mail: { subject: 'Document à renvoyer', title: 'Une autre version est attendue', cta: 'Voir la demande' },
      }
    case 'questionnaire': {
      const due = m.dueDate ? ` avant le ${frenchDate(m.dueDate)}` : ''
      return {
        title: 'Questionnaire à remplir', body: `Un questionnaire attend vos réponses${due}.`,
        intro: `un questionnaire attend vos réponses${due}. Vous pouvez le remplir en plusieurs fois.`,
        mail: { subject: 'Questionnaire à remplir', title: 'Un questionnaire vous attend', cta: 'Remplir le questionnaire' },
      }
    }
    case 'interviews_planned':
      return {
        title: 'Entretiens prévus', body: `${m.count} entretiens sont prévus à partir du ${frenchDate(m.from)}.`,
        intro: `${m.count} entretiens sont prévus à partir du ${frenchDate(m.from)}.`,
        mail: { subject: `${m.count} entretiens prévus`, title: `${m.count} entretiens sont prévus`, cta: 'Voir les entretiens' },
      }
    case 'interview_scheduled':
      return { title: `Entretien prévu : ${m.title}`, body: m.when, intro: 'l\'équipe d\'audit souhaite vous rencontrer.', mail: { ...INTERVIEW, subject: 'Entretien prévu', title: 'Un entretien est prévu', facts: interviewFacts(m) } }
    case 'interview_updated':
      return { title: `Entretien modifié : ${m.title}`, body: `Nouvel horaire ou lieu : ${m.when}.`, intro: 'l\'horaire ou le lieu d\'un entretien a changé. Voici le nouveau rendez-vous.', mail: { ...INTERVIEW, subject: 'Entretien modifié', title: 'Un entretien est modifié', facts: interviewFacts(m) } }
    case 'interview_postponed':
      return { title: `Entretien reporté : ${m.title}`, body: `Il était prévu ${m.when}. L'équipe vous proposera une autre date.`, intro: `l'entretien prévu ${m.when} est reporté. L'équipe d'audit vous proposera une autre date.`, mail: { ...INTERVIEW, subject: 'Entretien reporté', title: 'Un entretien est reporté', facts: [{ label: 'Sujet', value: m.title }] } }
    case 'interview_kept':
      return { title: `Horaire maintenu : ${m.title}`, body: `L'entretien reste prévu ${m.when}.`, intro: `l'équipe d'audit a lu votre demande. L'entretien reste prévu ${m.when}.`, mail: { ...INTERVIEW, subject: 'Horaire maintenu', title: 'L\'horaire est maintenu', facts: interviewFacts(m) } }
    case 'interview_cancelled':
      return { title: `Entretien annulé : ${m.title}`, body: `Il était prévu ${m.when}.`, intro: `l'entretien prévu ${m.when} est annulé.`, mail: { subject: 'Entretien annulé', title: 'Un entretien est annulé', cta: 'Voir les entretiens', facts: [{ label: 'Sujet', value: m.title }] } }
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
    const { title, body, intro, mail } = wording(message)
    await notifyMany(admin, people.map((p) => p.id), { type: 'invitation', title, body, link: path, metadata: { mission_id: mission.id } })
    await emailContacts(admin, target, people, {
      logType: `client_exchange_${message.kind}_${await fingerprint(message.kind.startsWith('interview') ? title + body : intro)}`, path,
      parts: { ...mail, body: intro, hint: "Tout se trouve dans l'onglet « Échanges ».", why: 'Vous recevez cet e-mail car vous répondez pour votre organisation dans cette mission.' },
    })
  } catch (err) {
    console.error('[client-exchanges]', err instanceof Error ? err.message : err)
  }
}
