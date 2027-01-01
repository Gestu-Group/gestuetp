import type { CabinetEmailBranding } from './email-branding.ts'
import { buildEmailFrom, loadCabinetEmailBranding } from './email-branding.ts'
import { logActivity } from './audit-log.ts'
import { resolveCabinetSiteUrl } from './cabinet-site-url.ts'
import { normalizeEmail, sameEmail } from './email-address.ts'
import { portalInviteEmail } from './email-templates/portal-invite.ts'
import { inviterName } from './inviter.ts'
import { sendEmail } from './resend.ts'
import { buildSetupLink, createSetupToken } from './setup-token.ts'

export interface PortalAccount { id: string; organization_id: string; role: string; is_active: boolean; activated: boolean }

const COLUMNS = 'id, organization_id, role, is_active, last_sign_in_at, password_changed_at'
export const TEAM_ACCOUNT = 'Cette adresse ne peut pas ouvrir le portail : elle sert déjà à un autre type de compte. Utilisez une autre adresse.'
export const SUSPENDED = 'Ce compte est archivé. Réactivez-le avant d\'inviter cette personne.'
export const ALREADY_ACTIVE = 'Ce compte est déjà activé. La personne peut se connecter, ou utiliser « Mot de passe oublié ? ».'

// deno-lint-ignore no-explicit-any
function toAccount(row: any): PortalAccount {
  return { id: row.id, organization_id: row.organization_id, role: row.role, is_active: row.is_active, activated: Boolean(row.last_sign_in_at || row.password_changed_at) }
}

/** Compte qui utilise déjà cette adresse, toutes organisations confondues. Lève une erreur si la lecture échoue. */
// deno-lint-ignore no-explicit-any
export async function findAccount(admin: any, email: string): Promise<PortalAccount | null> {
  const { data, error } = await admin.from('users').select(COLUMNS).ilike('email', sameEmail(email)).limit(1)
  if (error) throw new Error(`users: ${error.message}`)
  return data?.[0] ? toAccount(data[0]) : null
}

interface Caller { id: string; organization_id: string }
interface ResendResult { status: number; body: Record<string, unknown> }

/** Renvoie le lien d'activation d'un contact qui a déjà accès à la mission. Son rôle ne change pas. */
// deno-lint-ignore no-explicit-any
export async function resendPortalInvite(admin: any, caller: Caller, kind: 'client' | 'assujetti', input: { mission_id?: unknown; email?: unknown }): Promise<ResendResult> {
  const refuse = (status: number, error: string): ResendResult => ({ status, body: { error } })
  const email = normalizeEmail(input.email)
  if (typeof input.mission_id !== 'string' || !email) return refuse(400, 'Mission et adresse requises')

  const { data: mission, error: missionError } = await admin.from('missions').select('id, name, cabinet_id, client_id').eq('id', input.mission_id).maybeSingle()
  if (missionError) throw new Error(`missions: ${missionError.message}`)
  if (!mission || mission.cabinet_id !== caller.organization_id) return refuse(403, 'Mission non trouvée dans votre organisation')

  const { data: contacts, error: contactError } = await admin.from('client_portal_contacts')
    .select('id, contact_name, email, user_id').eq('client_org_id', mission.client_id).ilike('email', sameEmail(email)).limit(1)
  if (contactError) throw new Error(`client_portal_contacts: ${contactError.message}`)
  const contact = contacts?.[0]
  if (!contact?.user_id) return refuse(404, 'Cette personne n\'a pas encore été invitée.')

  const { data: access, error: accessError } = await admin.from('client_mission_access').select('id').eq('contact_id', contact.id).eq('mission_id', mission.id).limit(1)
  if (accessError) throw new Error(`client_mission_access: ${accessError.message}`)
  if (!access?.length) return refuse(404, 'Cette personne n\'a pas encore accès à cette mission. Invitez-la.')

  const { data: row, error: userError } = await admin.from('users').select(COLUMNS).eq('id', contact.user_id).maybeSingle()
  if (userError) throw new Error(`users: ${userError.message}`)
  if (!row) return refuse(404, 'Cette personne n\'a pas encore été invitée.')
  const account = toAccount(row)
  if (account.role !== 'client') return refuse(409, TEAM_ACCOUNT)
  if (!account.is_active) return refuse(409, SUSPENDED)
  if (account.activated) return refuse(409, ALREADY_ACTIVE)

  const token = await createSetupToken(admin, { userId: account.id, purpose: 'invite', ttlHours: 24, createdBy: caller.id })
  if ('error' in token) throw new Error(`password_setup_tokens: ${token.error}`)
  const siteUrl = await resolveCabinetSiteUrl(admin, caller.organization_id)
  const { data: org } = await admin.from('organizations').select('name').eq('id', caller.organization_id).maybeSingle()
  const branding: CabinetEmailBranding | null = await loadCabinetEmailBranding(admin, caller.organization_id)
  const sent = await sendEmail({
    to: contact.email,
    ...portalInviteEmail({
      kind, contactName: contact.contact_name, email: contact.email, orgName: org?.name ?? 'Votre auditeur', missionName: mission.name,
      inviter: await inviterName(admin, caller.id), existing: false, link: { url: buildSetupLink(siteUrl, token.raw), expiresAt: token.expiresAt }, branding,
    }),
    from: buildEmailFrom(branding),
    replyTo: branding?.supportEmail ?? undefined,
  })
  if (sent.error) {
    console.error('[portal-account] resend:', sent.error)
    return refuse(502, 'L\'e-mail n\'est pas parti. Réessayez dans un instant.')
  }
  await logActivity(admin, {
    organizationId: caller.organization_id, actorUserId: caller.id, action: 'portal.invitation_resent', targetType: 'portal_contact', targetId: contact.id,
    targetLabel: contact.contact_name, summary: `Invitation au portail renvoyée : ${contact.contact_name}`,
  })
  return { status: 200, body: { success: true, email_sent: true } }
}
