import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { resolveCabinetSiteUrl } from './cabinet-site-url.ts'
import { buildEmailFrom, type CabinetEmailBranding, loadCabinetEmailBranding } from './email-branding.ts'
import { clientEmail, type ClientMailParts } from './email-templates/client-mail.ts'
import { clientResultsWording, type ClientResultsMessage } from './email-templates/client-results.ts'
import { notifyMany } from './notify.ts'
import { claimReminder, recordResendId, releaseReminder } from './reminders.ts'
import { sendEmail } from './resend.ts'

/** Contacts du client sur une mission, et ce qu'on leur envoie à propos des résultats. */

export interface ClientContact {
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

/** Tous les rôles du portail : lire les résultats et le rapport ne demande aucun droit d'écriture. */
export const ALL_ROLES: PortalPermission[] = ['viewer', 'contributor', 'approver']

/** Contacts actifs du client qui ont l'un de ces rôles sur la mission. */
export async function findMissionContacts(admin: SupabaseClient, mission: ClientMission, permissions: PortalPermission[]): Promise<ClientContact[]> {
  const { data, error } = await admin
    .from('client_mission_access')
    .select('client_portal_contacts!inner(client_org_id, users!inner(id, first_name, email, is_active))')
    .eq('mission_id', mission.id)
    .in('permission', permissions)
    .eq('client_portal_contacts.client_org_id', mission.client_id)
    .eq('client_portal_contacts.users.is_active', true)
  if (error) throw new Error(`contacts: ${error.message}`)
  // Relations imbriquées non typées : forme fixée par le select ci-dessus.
  const rows = (data ?? []) as unknown as { client_portal_contacts: { users: ClientContact } }[]
  return [...new Map(rows.map((r) => [r.client_portal_contacts.users.id, r.client_portal_contacts.users])).values()]
}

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

/** Adresse de l'onglet Résultats du portail. */
export const clientResultsPath = (missionId: string): string => `/client/missions/${missionId}?onglet=resultats`

/**
 * Prévient les contacts dans l'application et par e-mail. Ne jette jamais : l'action est déjà faite.
 * Un seul e-mail par personne, mission, sujet et jour, même si plusieurs réponses se suivent.
 */
export async function informClientOfResults(
  admin: SupabaseClient, mission: ClientMission, people: ClientContact[], message: ClientResultsMessage,
): Promise<void> {
  if (people.length === 0) return
  const { title, body, parts } = clientResultsWording(message)
  const path = message.kind === 'report' ? `/client/missions/${mission.id}?onglet=rapports` : clientResultsPath(mission.id)
  await notifyMany(admin, people.map((p) => p.id), {
    type: message.kind === 'report' ? 'mission_closure' : 'client_review', title, body,
    link: 'assessmentId' in message ? `${path}&resultat=${message.assessmentId}` : path,
    metadata: { mission_id: mission.id },
  })
  await emailContacts(admin, mission, people, { logType: `client_results_${message.kind}`, path, parts })
}

/** Même envoi, à une seule personne ou à tous les contacts de ces rôles. Ne jette jamais. */
export async function informContacts(
  admin: SupabaseClient, mission: ClientMission, roles: PortalPermission[], message: ClientResultsMessage,
): Promise<void> {
  try {
    await informClientOfResults(admin, mission, await findMissionContacts(admin, mission, roles), message)
  } catch (err) {
    console.error('[client-approvers] contacts:', err instanceof Error ? err.message : err)
  }
}

interface ContactMail {
  /** Sujet de l'envoi : un seul e-mail par personne, mission, sujet et jour. */
  logType: string
  path: string
  parts: ClientMailParts
}

/** E-mail aux contacts d'une mission, à la marque du cabinet. Ne jette jamais. */
export async function emailContacts(admin: SupabaseClient, mission: ClientMission, people: ClientContact[], mail: ContactMail): Promise<void> {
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
  person: ClientContact,
  mail: ContactMail,
  { branding, url, logType }: { branding: CabinetEmailBranding | null; url: string; logType: string },
): Promise<void> {
  let claimed = false
  try {
    claimed = await claimReminder(admin, person.id, logType, mission.id)
    if (!claimed) return
    const result = await sendEmail({
      to: person.email,
      ...clientEmail(mail.parts, { firstName: person.first_name ?? '', missionName: mission.name, url }, branding),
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
