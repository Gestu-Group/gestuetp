import { platformBrand } from '../brand.ts'
import type { CabinetEmailBranding } from '../email-branding.ts'
import { dakarTime, type Email, isWhiteLabel, renderEmail } from './layout.ts'

/** Invitations de l'équipe et mots de passe. */

type Branding = CabinetEmailBranding | null

export interface SetupLink { url: string; expiresAt: string }

const until = (link: SetupLink): string => `${dakarTime(link.expiresAt)} (heure de Dakar)`

export const activation = (link: SetupLink): { preview: string; cta: { label: string; url: string }; hint: string; showLink: true } => ({
  preview: `Activez votre compte avant le ${dakarTime(link.expiresAt)}.`,
  cta: { label: 'Activer mon compte', url: link.url },
  hint: `Lien valable jusqu'au ${until(link)}. Passé ce délai, la page vous proposera d'en recevoir un nouveau.`,
  showLink: true,
})

interface TeamInvite {
  firstName: string
  email: string
  orgName: string
  /** Personne de l'équipe qui invite ; absente quand le compte est créé par Gëstu. */
  inviter?: string | null
  roleName?: string | null
  resend?: boolean
  link: SetupLink
  branding: Branding
}

export function teamInviteEmail({ firstName, email, orgName, inviter, roleName, resend, link, branding }: TeamInvite): Email {
  const place = isWhiteLabel(branding) ? branding.cabinetName : platformBrand()
  const what = isWhiteLabel(branding) ? '' : ` sur ${place}, la plateforme où elle suit ses audits et ses risques`
  const body = resend
    ? `voici un nouveau lien pour activer votre compte${isWhiteLabel(branding) ? '' : ` ${place}`}.`
    : inviter
    ? `${inviter} vous invite à rejoindre votre équipe${what}.`
    : `un compte vous attend pour rejoindre votre équipe${what}.`
  return renderEmail({
    subject: resend || !inviter ? `Activez votre compte ${place}` : isWhiteLabel(branding) ? `${inviter} vous invite à rejoindre ${place}` : `${inviter} vous invite sur ${place}`,
    ...activation(link),
    title: resend ? 'Activez votre compte' : 'Rejoignez votre équipe',
    firstName, body,
    facts: [{ label: 'Organisation', value: orgName }, { label: 'Votre compte', value: email }, ...(roleName ? [{ label: 'Votre rôle', value: roleName }] : [])],
    why: `Vous recevez cet e-mail car un compte a été créé à votre adresse${inviter ? ` par ${inviter}` : ''}. Vous ne vous y attendiez pas ? Ignorez ce message.`,
  }, branding)
}

export function ownerInviteEmail({ firstName, email, orgName, link, branding }: Omit<TeamInvite, 'inviter' | 'roleName' | 'resend'>): Email {
  const place = isWhiteLabel(branding) ? branding.cabinetName : platformBrand()
  return renderEmail({
    subject: `Votre espace ${place} est prêt`,
    ...activation(link),
    title: 'Votre espace est prêt', firstName,
    body: 'vous administrez cet espace. Activez votre compte, puis invitez votre équipe et lancez votre première mission.',
    facts: [{ label: 'Organisation', value: orgName }, { label: 'Votre compte', value: email }],
    why: 'Vous recevez cet e-mail car cet espace a été créé à votre adresse. Vous ne vous y attendiez pas ? Ignorez ce message.',
  }, branding)
}

interface PasswordReset {
  firstName: string | null
  link: SetupLink
  /** Lien envoyé par l'assistance, et non demandé depuis la page de connexion. */
  bySupport?: boolean
  branding: Branding
}

export function passwordResetEmail({ firstName, link, bySupport, branding }: PasswordReset): Email {
  const account = isWhiteLabel(branding) ? 'votre compte' : `votre compte ${platformBrand()}`
  return renderEmail({
    subject: 'Choisissez un nouveau mot de passe',
    preview: 'Lien valable une heure. Votre mot de passe actuel reste le même tant que vous n\'en changez pas.',
    title: 'Choisissez un nouveau mot de passe', firstName,
    body: bySupport ? `l'assistance vous envoie ce lien pour changer le mot de passe de ${account}.` : `vous avez demandé à changer le mot de passe de ${account}.`,
    cta: { label: 'Choisir mon mot de passe', url: link.url },
    hint: `Lien valable une heure, jusqu'au ${until(link)}.`,
    showLink: true,
    why: 'Vous n\'avez rien demandé ? Ignorez cet e-mail : votre mot de passe reste le même.',
  }, branding)
}

/** Sans lien vers la connexion : un message de sécurité qui demande de cliquer ressemble à une fraude. */
export function passwordChangedEmail({ firstName, at, branding }: { firstName: string | null; at: string; branding: Branding }): Email {
  return renderEmail({
    subject: 'Votre mot de passe a été changé',
    preview: `Le ${dakarTime(at)}. Si c'est vous, rien à faire.`,
    title: 'Votre mot de passe a été changé', firstName,
    body: `le changement a eu lieu le ${dakarTime(at)} (heure de Dakar). Vos autres appareils ont été déconnectés. Si c'est bien vous, vous n'avez rien à faire.`,
    note: { tone: 'alert', title: 'Ce n\'est pas vous ?', text: 'Ouvrez vous-même la page de connexion, choisissez « Mot de passe oublié ? », puis prévenez votre administrateur.' },
    why: 'Par sécurité, ce message ne contient aucun lien vers la connexion.',
  }, branding)
}
