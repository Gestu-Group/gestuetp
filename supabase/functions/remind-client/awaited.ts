import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { informClientOfExchange } from '../_shared/client-exchanges.ts'
import { CHECK_FAILED, MISSION_CLOSED } from '../_shared/mission-steps.ts'
import { isInMissionTeam, NOT_IN_TEAM } from '../_shared/mission-team.ts'

interface Mission { id: string; name: string; status: string; cabinet_id: string; client_id: string | null; lead_auditor_id: string | null; associate_id: string | null }
interface Reply { body: Record<string, unknown>; status: number }

const DAY = 86_400_000
const refusal = (error: string, status: number): Reply => ({ body: { error }, status })

/** Rappel des documents qu'un contrôle attend. L'auditeur du contrôle peut le faire lui-même, une fois par jour. */
export async function remindAwaitedDocuments(admin: SupabaseClient, mission: Mission, callerId: string, assessmentId: string): Promise<Reply> {
  if (!(await isInMissionTeam(admin, callerId, mission))) return refusal(NOT_IN_TEAM, 403)
  if (mission.status === 'closure') return refusal(MISSION_CLOSED, 409)
  const { data: assessment, error: assessmentError } = await admin
    .from('control_assessments').select('id, auditor_id').eq('id', assessmentId).eq('mission_id', mission.id).maybeSingle()
  if (assessmentError) { console.error('remind-client contrôle:', assessmentError.message); return refusal(CHECK_FAILED, 500) }
  if (!assessment || ![assessment.auditor_id, mission.lead_auditor_id, mission.associate_id].includes(callerId)) {
    return refusal('Seuls l\'auditeur de ce contrôle et les responsables de la mission peuvent relancer le client', 403)
  }
  const { data, error } = await admin.from('assessment_waits')
    .select('request:mission_evidence_requests!inner(id, status, due_date, last_reminder_at)').eq('assessment_id', assessment.id)
  if (error) { console.error('remind-client attente:', error.message); return refusal(CHECK_FAILED, 500) }
  // Relation imbriquée non typée : forme fixée par le select ci-dessus.
  const open = ((data ?? []) as unknown as { request: { id: string; status: string; due_date: string | null; last_reminder_at: string | null } }[])
    .map((w) => w.request).filter((r) => r.status === 'pending' || r.status === 'reissued')
  if (open.length === 0) return refusal('Ce contrôle n\'attend plus de document. Rechargez la page.', 409)
  const due = open.filter((r) => !r.last_reminder_at || Date.now() - Date.parse(r.last_reminder_at) > DAY)
  if (due.length === 0) return refusal('Le client a déjà été relancé aujourd\'hui pour ce contrôle.', 409)

  // Noté avant l'envoi : deux clics rapprochés ne font qu'un message.
  const { data: taken, error: noted } = await admin.from('mission_evidence_requests').update({ last_reminder_at: new Date().toISOString() })
    .in('id', due.map((r) => r.id)).in('status', ['pending', 'reissued'])
    .or(`last_reminder_at.is.null,last_reminder_at.lt.${new Date(Date.now() - DAY).toISOString()}`).select('id')
  if (noted) { console.error('remind-client date:', noted.message); return refusal(CHECK_FAILED, 500) }
  if (!taken || taken.length === 0) return refusal('Le client a déjà été relancé aujourd\'hui pour ce contrôle.', 409)
  const dates = due.map((r) => r.due_date).filter((d): d is string => d !== null).sort()
  await informClientOfExchange(admin, mission, { kind: 'documents_reminder', count: taken.length, dueDate: dates[0] ?? null })
  return { body: { success: true, count: taken.length }, status: 200 }
}
