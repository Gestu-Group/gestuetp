import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { emailContacts, findMissionContacts, type ClientMission, type PortalPermission } from './client-approvers.ts'
import { clientMailHtml } from './email-templates/client-mail.ts'
import { notifyMany } from './notify.ts'

/** Plan d'action : qui répond au nom du client, et ce qu'on lui envoie. */

/** Rôles du portail qui répondent à une action. Une personne en lecture seule consulte. */
export const ACTION_ROLES: PortalPermission[] = ['contributor', 'approver']

/** Délai laissé au client pour répondre, en jours, si le chef de mission n'en choisit pas un autre. */
export const DEFAULT_RESPONSE_DAYS = 15

export const MAX_TEXT = 2000

export type ActionMessage =
  | { kind: 'created'; count: number }
  | { kind: 'precision' | 'rejected'; actionId: string; code: string; comment: string }
  | { kind: 'accepted'; actionId: string; code: string }

/** Nom enregistré avec chaque échange. */
export function personName(p: { first_name: string | null; last_name: string | null } | null): string | null {
  return [p?.first_name, p?.last_name].filter(Boolean).join(' ').trim() || null
}

const actionPlanPath = (missionId: string): string => `/client/missions/${missionId}?onglet=plan-action`

function wording(message: ActionMessage): { title: string; body: string; intro: string } {
  switch (message.kind) {
    case 'created': {
      const many = message.count > 1
      return {
        title: many ? 'Actions correctives à préparer' : 'Action corrective à préparer',
        body: `${message.count} action${many ? 's attendent' : ' attend'} votre réponse.`,
        intro: `${message.count} action${many ? 's correctives attendent' : ' corrective attend'} votre réponse. Dites ce que vous comptez faire et pour quand.`,
      }
    }
    case 'precision':
      return {
        title: `Précision demandée : ${message.code}`, body: message.comment,
        intro: "l'équipe d'audit demande une précision sur votre plan d'action. Complétez votre réponse, puis renvoyez-la.",
      }
    case 'rejected':
      return {
        title: `Nouvelle réponse demandée : ${message.code}`, body: message.comment,
        intro: "l'équipe d'audit n'a pas retenu une de vos réponses au plan d'action. Proposez une autre action.",
      }
    case 'accepted':
      return {
        title: `Réponse acceptée : ${message.code}`, body: "L'équipe d'audit a accepté votre réponse.",
        intro: "l'équipe d'audit a accepté une de vos réponses au plan d'action.",
      }
  }
}

/** Prévient les contacts qui répondent pour cette mission. Ne jette jamais : l'action est déjà faite. */
export async function informClientOfActions(admin: SupabaseClient, mission: ClientMission, message: ActionMessage): Promise<void> {
  try {
    const people = await findMissionContacts(admin, mission, ACTION_ROLES)
    if (people.length === 0) return
    const path = actionPlanPath(mission.id)
    const { title, body, intro } = wording(message)
    await notifyMany(admin, people.map((p) => p.id), {
      type: 'car', title, body,
      link: message.kind === 'created' ? path : `${path}&action=${message.actionId}`,
      metadata: { mission_id: mission.id },
    })
    const subject = `Plan d'action : ${mission.name}`
    await emailContacts(admin, mission, people, {
      logType: `client_actions_${message.kind}`, path, subject,
      html: (ctx, branding) => clientMailHtml({
        subject, intro,
        hint: "Les actions se trouvent dans l'onglet « Plan d'action ».",
        why: "Vous recevez cet e-mail car vous répondez pour votre organisation dans cette mission.",
      }, ctx, branding),
    })
  } catch (err) {
    console.error('[client-actions]', err instanceof Error ? err.message : err)
  }
}
