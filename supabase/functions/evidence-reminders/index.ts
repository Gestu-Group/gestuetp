import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { sendEmail } from '../_shared/resend.ts'
import { reminderHtml, reminderSubject, type ReminderContext } from '../_shared/email-templates/reminder.ts'
import { buildEmailFrom, loadCabinetEmailBranding } from '../_shared/email-branding.ts'
import { resolveOrgVocab } from '../_shared/vocab.ts'
import { claimReminder, isCronCall, recordResendId, releaseReminder } from '../_shared/reminders.ts'
import { dueReminder, highestPalier, type DueReminder, type EvidenceRequest } from './plan.ts'
import { findRecipients, type Recipient } from './recipients.ts'

/**
 * Relances graduées (J+3, J+7, J+14) des preuves attendues du client.
 * Un seul message par personne et par mission, qui liste tous les documents concernés.
 *
 * Appel réservé à la tâche planifiée (x-cron-secret). Corps facultatif, pour un essai :
 *   { "dry_run": true }      compte les messages sans rien envoyer ni enregistrer
 *   { "mission_id": "..." }  se limite à une mission
 */
const PAGE = 1000

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  if (!isCronCall(req, 'EVIDENCE_CRON_SECRET')) return json({ error: 'Non autorisé' }, 401)

  try {
    const options = await req.json().catch(() => ({})) as { dry_run?: boolean; mission_id?: string }
    const dryRun = options.dry_run === true
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    const now = new Date()
    const byMission = new Map<string, DueReminder[]>()
    for (const request of await loadRequests(admin, options.mission_id)) {
      const due = dueReminder(request, now)
      if (due) byMission.set(request.mission_id, [...(byMission.get(request.mission_id) ?? []), due])
    }

    let sent = 0, skipped = 0, failed = 0
    for (const [missionId, items] of byMission) {
      const { client_id: clientId } = items[0].request.mission
      // Une mission en erreur ne doit pas priver les autres de leurs rappels.
      try {
        const recipients = clientId ? await findRecipients(admin, missionId, clientId) : []
        for (const person of recipients) {
          if (!person.email || !person.email_preferences?.reminders_enabled) { skipped++; continue }
          const outcome = await remind(admin, person, items, dryRun)
          if (outcome === 'sent') sent++
          else if (outcome === 'failed') failed++
          else skipped++
        }
      } catch (err) {
        console.error(`[evidence-reminders] mission ${missionId}:`, err instanceof Error ? err.message : String(err))
        failed++
      }
    }
    console.log(`[evidence-reminders] dry_run=${dryRun} sent=${sent} skipped=${skipped} failed=${failed}`)
    return json({ dry_run: dryRun, sent, skipped, failed })
  } catch (err) {
    console.error('[evidence-reminders]', err instanceof Error ? err.message : String(err))
    return json({ error: 'Erreur interne' }, 500)
  }
})

/** Demandes en attente des missions réelles, actives et non clôturées. */
async function loadRequests(admin: SupabaseClient, missionId?: string): Promise<EvidenceRequest[]> {
  const rows: EvidenceRequest[] = []
  for (;;) {
    let query = admin
      .from('mission_evidence_requests')
      .select(`
        id, mission_id, status, due_date, created_at, auditor_decided_at,
        evidence_catalog!inner(name, control:controls(code)),
        mission:missions!inner(name, client_id, cabinet_id, client:organizations!missions_client_id_fkey(name))
      `, { count: 'exact' })
      .in('status', ['pending', 'reissued'])
      .eq('mission.is_demo', false)
      .eq('mission.is_active', true)
      .neq('mission.status', 'closure')
      .order('id')
      .range(rows.length, rows.length + PAGE - 1)
    if (missionId) query = query.eq('mission_id', missionId)
    const { data, error, count } = await query
    if (error) throw new Error(`demandes: ${error.message}`)
    // Relations imbriquées non typées : forme fixée par le select ci-dessus.
    rows.push(...((data ?? []) as unknown as EvidenceRequest[]))
    if (!data?.length || rows.length >= (count ?? 0)) return rows
  }
}

async function remind(admin: SupabaseClient, person: Recipient, items: DueReminder[], dryRun: boolean): Promise<'sent' | 'skipped' | 'failed'> {
  if (dryRun) {
    const { data, error } = await admin.from('email_log').select('type, related_id')
      .eq('user_id', person.id).in('related_id', items.map((i) => i.request.id))
    if (error) throw new Error(`email_log: ${error.message}`)
    const done = new Set((data ?? []).map((l) => `${l.type}/${l.related_id}`))
    return items.some((i) => !done.has(`${i.logType}/${i.request.id}`)) ? 'sent' : 'skipped'
  }

  const { mission, mission_id: missionId } = items[0].request
  const [branding, vocab] = await Promise.all([loadCabinetEmailBranding(admin, mission.cabinet_id), resolveOrgVocab(admin, mission.cabinet_id)])

  const claimed: DueReminder[] = []
  const release = (): Promise<void[]> => Promise.all(claimed.map((i) => releaseReminder(admin, person.id, i.logType, i.request.id)))
  try {
    for (const i of items) if (await claimReminder(admin, person.id, i.logType, i.request.id)) claimed.push(i)
    if (claimed.length === 0) return 'skipped'

    const appBaseUrl = Deno.env.get('APP_BASE_URL') ?? 'https://app.gestugroup.com'
    const palier = highestPalier(claimed)
    const ctx: ReminderContext = {
      recipientFirstName: person.first_name ?? '',
      documents: claimed.map(({ request: r, ageDays }) => ({
        name: r.evidence_catalog?.name ?? 'Document demandé',
        controlCode: r.evidence_catalog?.control?.code ?? null,
        requestedAt: r.created_at,
        ageDays,
        overdue: r.due_date !== null && r.status !== 'reissued',
      })),
      missionName: mission.name,
      clientName: mission.client?.name ?? '',
      uploadUrl: `${appBaseUrl}/client/missions/${missionId}`,
      unsubscribeUrl: `${appBaseUrl}/unsubscribe?token=${encodeURIComponent(person.email_preferences?.unsubscribe_token ?? '')}`,
      auditorTerm: vocab.auditorTerm,
      missionTerm: vocab.missionTerm,
    }
    const result = await sendEmail({
      to: person.email,
      subject: reminderSubject(palier, ctx),
      html: reminderHtml(palier, ctx, { branding }),
      from: buildEmailFrom(branding),
      replyTo: branding?.supportEmail ?? undefined,
    })
    if (result.error) {
      console.error('[evidence-reminders] envoi:', result.error)
      await release()
      return 'failed'
    }

    const { error } = await admin.from('mission_evidence_requests')
      .update({ last_reminder_at: new Date().toISOString() }).in('id', claimed.map((i) => i.request.id))
    if (error) console.error('[evidence-reminders] last_reminder_at:', error.message)
    await Promise.all(claimed.map((i) => recordResendId(admin, person.id, i.logType, i.request.id, result.id)))
    return 'sent'
  } catch (err) {
    await release()
    throw err
  }
}
