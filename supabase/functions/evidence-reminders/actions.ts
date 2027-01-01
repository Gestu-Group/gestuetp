import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { resolveCabinetSiteUrl } from '../_shared/cabinet-site-url.ts'
import { actionPlanPath } from '../_shared/client-actions.ts'
import { buildEmailFrom, loadCabinetEmailBranding } from '../_shared/email-branding.ts'
import { renderEmail } from '../_shared/email-templates/layout.ts'
import { notify } from '../_shared/notify.ts'
import { claimReminder, recordResendId, releaseReminder } from '../_shared/reminders.ts'
import { sendEmail } from '../_shared/resend.ts'
import { actionSummary, type ActionToRemind, type DueAction, dueAction } from './actionPlan.ts'
import { readPages } from './pages.ts'
import { findRecipients, type Recipient } from './recipients.ts'

export interface Tally { sent: number; skipped: number; failed: number }

/** Rappels du plan d'action : un message par personne et par mission, et chaque retard signalé une fois à l'équipe. */
export async function remindActions(admin: SupabaseClient, now: Date, dryRun: boolean, missionId?: string): Promise<Tally> {
  const tally: Tally = { sent: 0, skipped: 0, failed: 0 }
  const byMission = new Map<string, DueAction[]>()
  for (const action of await loadActions(admin, missionId)) {
    const due = dueAction(action, now)
    if (due) byMission.set(action.mission_id, [...(byMission.get(action.mission_id) ?? []), due])
  }
  for (const [id, items] of byMission) {
    // Une mission en erreur ne doit pas priver les autres de leurs rappels.
    try {
      const { mission } = items[0].action
      // Seulement les personnes qui ont accès à la mission : aucun autre compte n'est prévenu à leur place.
      for (const person of mission.client_id ? await findRecipients(admin, id, mission.client_id, false) : []) {
        if (!person.email || !person.email_preferences?.reminders_enabled) { tally.skipped++; continue }
        tally[await remindPerson(admin, person, items, dryRun)]++
      }
      if (!dryRun) await alertTeam(admin, id, items.filter((i) => i.late))
    } catch (err) {
      console.error(`[evidence-reminders] plan ${id}:`, err instanceof Error ? err.message : String(err))
      tally.failed++
    }
  }
  return tally
}

/** Actions qui attendent le client, sur les missions réelles et actives. */
function loadActions(admin: SupabaseClient, missionId?: string): Promise<ActionToRemind[]> {
  return readPages<ActionToRemind>('actions', (from, to) => {
    const query = admin.from('corrective_action_requests').select(`
        id, mission_id, status, deadline, client_target_date, response_due_date,
        mission:missions!inner(name, client_id, cabinet_id, lead_auditor_id, associate_id, mission_action_plans(reminders))
      `, { count: 'exact' })
      .in('status', ['open', 'in_progress']).eq('mission.is_demo', false).eq('mission.is_active', true)
      .order('id').range(from, to)
    return missionId ? query.eq('mission_id', missionId) : query
  })
}

async function remindPerson(admin: SupabaseClient, person: Recipient, items: DueAction[], dryRun: boolean): Promise<keyof Tally> {
  if (dryRun) {
    const { data, error } = await admin.from('email_log').select('type, related_id').eq('user_id', person.id).in('related_id', items.map((i) => i.action.id))
    if (error) throw new Error(`email_log: ${error.message}`)
    const known = new Set((data ?? []).map((l) => `${l.type}/${l.related_id}`))
    return items.some((i) => !known.has(`${i.logType}/${i.action.id}`)) ? 'sent' : 'skipped'
  }
  const { mission, mission_id: missionId } = items[0].action
  const claimed: DueAction[] = []
  const release = (): Promise<void[]> => Promise.all(claimed.map((i) => releaseReminder(admin, person.id, i.logType, i.action.id)))
  try {
    for (const i of items) if (await claimReminder(admin, person.id, i.logType, i.action.id)) claimed.push(i)
    if (claimed.length === 0) return 'skipped'
    const [branding, siteUrl] = await Promise.all([loadCabinetEmailBranding(admin, mission.cabinet_id), resolveCabinetSiteUrl(admin, mission.cabinet_id)])
    const { title, lines } = actionSummary(claimed)
    const path = actionPlanPath(missionId)
    const email = renderEmail({
      subject: `${title} : ${mission.name}`, preview: lines.join(', '), title, firstName: person.first_name ?? '',
      body: `il reste ${lines.join(', ')}. Le détail se lit dans votre espace.`,
      facts: [{ label: 'Mission', value: mission.name }],
      cta: { label: 'Ouvrir le plan d\'action', url: `${siteUrl}${path}` },
      hint: 'Vous êtes bloqué ? Prévenez l\'équipe d\'audit : elle peut accepter une autre date.',
      why: 'Vous recevez cet e-mail car vous répondez pour votre organisation dans cette mission.',
      unsubscribeUrl: `${siteUrl}/unsubscribe?token=${encodeURIComponent(person.email_preferences?.unsubscribe_token ?? '')}`,
    }, branding)
    const result = await sendEmail({ to: person.email, ...email, from: buildEmailFrom(branding), replyTo: branding?.supportEmail ?? undefined })
    if (result.error) {
      console.error('[evidence-reminders] envoi:', result.error)
      await release()
      return 'failed'
    }
    await notify(admin, { userId: person.id, type: 'car', title, body: `Il reste ${lines.join(', ')}.`, link: path, metadata: { mission_id: missionId } })
    const { error } = await admin.from('corrective_action_requests').update({ last_reminder_at: new Date().toISOString() })
      .in('id', claimed.map((i) => i.action.id)).in('status', ['open', 'in_progress'])
    if (error) console.error('[evidence-reminders] last_reminder_at:', error.message)
    await Promise.all(claimed.map((i) => recordResendId(admin, person.id, i.logType, i.action.id, result.id)))
    return 'sent'
  } catch (err) {
    await release()
    throw err
  }
}

/** Dans l'application seulement, une fois par échéance dépassée. */
async function alertTeam(admin: SupabaseClient, missionId: string, late: DueAction[]): Promise<void> {
  if (late.length === 0) return
  const { mission } = late[0].action
  for (const userId of new Set([mission.lead_auditor_id, mission.associate_id])) {
    if (!userId) continue
    let fresh = 0
    for (const i of late) if (await claimReminder(admin, userId, `action_team_late_${i.due}`, i.action.id)) fresh++
    if (fresh === 0) continue
    await notify(admin, {
      userId, type: 'car', title: fresh > 1 ? `${fresh} actions en retard chez le client` : 'Une action en retard chez le client',
      body: mission.name, link: `/missions/${missionId}?tab=action_plan&vue=client`, metadata: { mission_id: missionId },
    })
  }
}
