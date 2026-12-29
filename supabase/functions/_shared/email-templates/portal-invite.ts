import type { CabinetEmailBranding } from '../email-branding.ts'
import { activation, type SetupLink } from './auth.ts'
import { type Email, renderEmail } from './layout.ts'

/** Invitation d'une personne extérieure : client, assujetti ou fournisseur. */

export type PortalInviteKind = 'client' | 'assujetti' | 'fournisseur'

interface PortalInvite {
  kind: PortalInviteKind
  contactName: string
  email: string
  /** Cabinet ou régulateur qui invite. */
  orgName: string
  inviter: string | null
  missionName?: string | null
  /** Le compte existait déjà : la personne a peut-être déjà choisi son mot de passe. */
  existing: boolean
  link: SetupLink
  branding: CabinetEmailBranding | null
}

const TEXTS: Record<PortalInviteKind, { subject: string; title: string; gives: string; does: string; fact: string }> = {
  client: {
    subject: 'vous invite à suivre votre mission', title: 'Votre mission se suit en ligne', gives: 'vous ouvre l\'accès à votre mission',
    does: 'Vous y enverrez vos documents, répondrez aux questions et suivrez les résultats.', fact: 'Mission',
  },
  assujetti: {
    subject: 'vous ouvre son portail', title: 'Vos échanges se font en ligne', gives: 'vous ouvre l\'accès à son portail',
    does: 'Vous y enverrez vos documents, répondrez aux questions et suivrez vos contrôles.', fact: 'Contrôle',
  },
  fournisseur: {
    subject: 'vous invite à une évaluation de sécurité', title: 'Une évaluation de sécurité vous attend', gives: 'vous invite à répondre à une évaluation de sécurité',
    does: 'Vous pourrez répondre en plusieurs fois et joindre vos justificatifs.', fact: 'Évaluation',
  },
}

export function portalInviteEmail(p: PortalInvite): Email {
  const t = TEXTS[p.kind]
  const start = activation(p.link)
  return renderEmail({
    ...start,
    subject: `${p.orgName} ${t.subject}`,
    title: t.title,
    firstName: p.contactName.trim().split(/\s+/)[0],
    body: `${p.orgName} ${t.gives}. ${t.does}`,
    facts: [
      ...(p.missionName ? [{ label: t.fact, value: p.missionName }] : []),
      ...(p.inviter ? [{ label: 'Invitation de', value: p.inviter }] : []),
      { label: 'Votre compte', value: p.email },
    ],
    hint: p.existing ? `${start.hint} Vous avez déjà choisi votre mot de passe ? Connectez-vous comme d'habitude.` : start.hint,
    why: `Vous recevez cet e-mail car ${p.orgName} vous a désigné comme contact.`,
  }, p.branding)
}
