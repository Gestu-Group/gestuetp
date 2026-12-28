import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { resolveCabinetSiteUrl } from './cabinet-site-url.ts'
import { buildEmailFrom, type CabinetEmailBranding, loadCabinetEmailBranding } from './email-branding.ts'
import type { ClientMailContext } from './email-templates/client-mail.ts'
import { clientResultsHtml, clientResultsSubject, type ClientResultsMessage } from './email-templates/client-results.ts'
import { notifyMany } from './notify.ts'
import { claimReminder, recordResendId, releaseReminder } from './reminders.ts'
import { sendEmail } from './resend.ts'

/** Personnes qui valident les résultats au nom du client, et ce qu'on leur envoie. */

export interface ClientApprover {
  id: string
  first_name: string | null
  email: string
}

export interface ClientMission {
  id: string
  name: string
  cabinet_id: string
  client_id: string
}

export type PortalPermission = 'viewer' | 'contributor' | 'approver'

/** Contacts actifs, approbateurs sur cette mission : les mêmes que ceux acceptés par client-review-assessment. */
export const findClientApprovers = (admin: SupabaseClient, mission: ClientMission): Promise<ClientApprover[]> =>
  findMissionContacts(admin, mission, ['approver'])

/** Contacts actifs du client qui ont l'un de ces rôles sur la mission. */
export async function findMissionContacts(admin: SupabaseClient, mission: ClientMission, permissions: PortalPermission[]): Promise<ClientApprover[]> {
  const { data, error } = await admin
    .from('client_mission_access')
    .select('client_portal_contacts!inner(client_org_id, users!inner(id, first_name, email, is_active))')
    .eq('mission_id', mission.id)
    .in('permission', permissions)
    .eq('client_portal_contacts.client_org_id', mission.client_id)
    .eq('client_portal_contacts.users.is_active', true)
  if (error) throw new Error(`contacts: ${error.message}`)
  // Relations imbriquées non typées : forme fixée par le select ci-dessus.
  const rows = (data ?? []) as unknown as { client_portal_contacts: { users: ClientApprover } }[]
  return [...new Map(rows.map((r) => [r.client_portal_contacts.users.id, r.client_portal_contacts.users])).values()]
}

/** L'appelant est-il approbateur de cette mission, au nom de son client ? */
export const isMissionApprover = (admin: SupabaseClient, userId: string, mission: { id: string; client_id: string }): Promise<boolean> =>
  hasMissionRole(admin, userId, mission, ['approver'])

/** L'appelant a-t-il l'un de ces rôles sur la mission, au nom de son client ? Faux en cas d'erreur. */
export async function hasMissionRole(
  admin: SupabaseClient, userId: string, mission: { id: string; client_id: string }, permissions: PortalPermission[],
): Promise<boolean> {
  const { data, error } = await admin
    .from('client_mission_access')
    .select('permission, client_portal_contacts!inner(user_id, client_org_id)')
    .eq('mission_id', mission.id)
    .eq('client_portal_contacts.user_id', userId)
    .eq('client_portal_contacts.client_org_id', mission.client_id)
    .in('permission', permissions)
    .limit(1)
  if (error) console.error('[client-approvers] droits:', error.message)
  return (data ?? []).length > 0
}

/** Inscrit « validé par le client » au suivi de la mission quand plus aucun résultat n'attend. */
export async function recordClientValidated(admin: SupabaseClient, mission: { id: string; cabinet_id: string }, userId: string): Promise<void> {
  const { data: remaining, error } = await admin
    .from('control_assessments')
    .select('id')
    .eq('mission_id', mission.id)
    .neq('status', 'approved')
    .limit(1)
  if (error) console.error('[client-approvers] reste à valider:', error.message)
  if (!remaining || remaining.length > 0) return
  const { error: eventError } = await admin.from('mission_status_events').insert({
    mission_id: mission.id,
    organization_id: mission.cabinet_id,
    event_type: 'client_validated',
    actor_user_id: userId,
  })
  if (eventError) console.error('[client-approvers] suivi:', eventError.message)
}

/** Adresse de l'onglet Résultats du portail. */
export const clientResultsPath = (missionId: string): string => `/client/missions/${missionId}?onglet=resultats`

/**
 * Prévient les approbateurs dans l'application et par e-mail. Ne jette jamais : l'action est déjà faite.
 * Un seul e-mail par personne, mission, sujet et jour, même si plusieurs résultats reviennent à la suite.
 */
export async function informClientApprovers(
  admin: SupabaseClient,
  mission: ClientMission,
  approvers: ClientApprover[],
  message: ClientResultsMessage,
): Promise<void> {
  if (approvers.length === 0) return
  const returned = message.kind === 'returned'
  await notifyMany(admin, approvers.map((a) => a.id), {
    type: 'client_review',
    title: returned ? 'Résultat à relire' : 'Résultats à valider',
    body: returned
      ? 'Un résultat que vous aviez contesté vous est renvoyé pour décision.'
      : `${message.count} résultat${message.count > 1 ? 's vous ont été transmis' : ' vous a été transmis'} pour validation.`,
    link: message.kind === 'returned' ? `${clientResultsPath(mission.id)}&resultat=${message.assessmentId}` : clientResultsPath(mission.id),
    metadata: { mission_id: mission.id },
  })
  await emailContacts(admin, mission, approvers, {
    logType: `client_results_${message.kind}`,
    path: clientResultsPath(mission.id),
    subject: clientResultsSubject(message, mission.name),
    html: (ctx, branding) => clientResultsHtml(message, ctx, branding),
  })
}

interface ContactMail {
  /** Sujet de l'envoi : un seul e-mail par personne, mission, sujet et jour. */
  logType: string
  path: string
  subject: string
  html: (ctx: ClientMailContext, branding: CabinetEmailBranding | null) => string
}

/** E-mail aux contacts d'une mission, à la marque du cabinet. Ne jette jamais. */
export async function emailContacts(admin: SupabaseClient, mission: ClientMission, people: ClientApprover[], mail: ContactMail): Promise<void> {
  try {
    const [branding, siteUrl] = await Promise.all([
      loadCabinetEmailBranding(admin, mission.cabinet_id),
      resolveCabinetSiteUrl(admin, mission.cabinet_id),
    ])
    const logType = `${mail.logType}_${new Date().toISOString().slice(0, 10)}`
    await Promise.all(people.map((person) => emailContact(admin, mission, person, mail, { branding, url: `${siteUrl}${mail.path}`, logType })))
  } catch (err) {
    console.error('[client-approvers] e-mail:', err instanceof Error ? err.message : err)
  }
}

/** Un envoi en échec n'empêche pas les autres et libère sa réservation. */
async function emailContact(
  admin: SupabaseClient,
  mission: ClientMission,
  person: ClientApprover,
  mail: ContactMail,
  { branding, url, logType }: { branding: CabinetEmailBranding | null; url: string; logType: string },
): Promise<void> {
  let claimed = false
  try {
    claimed = await claimReminder(admin, person.id, logType, mission.id)
    if (!claimed) return
    const result = await sendEmail({
      to: person.email,
      subject: mail.subject,
      html: mail.html({ firstName: person.first_name ?? '', missionName: mission.name, url }, branding),
      from: buildEmailFrom(branding),
      replyTo: branding?.supportEmail ?? undefined,
    })
    if (result.error) throw new Error(result.error)
    await recordResendId(admin, person.id, logType, mission.id, result.id)
  } catch (err) {
    console.error('[client-approvers] envoi:', err instanceof Error ? err.message : err)
    if (claimed) await releaseReminder(admin, person.id, logType, mission.id)
  }
}
