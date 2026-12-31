import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { logActivity } from '../_shared/audit-log.ts'
import { informContacts } from '../_shared/client-approvers.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'
import { notify } from '../_shared/notify.ts'

const MAX_TEXT = 2000

/**
 * Décision du chef de mission ou de l'associé sur une observation du client :
 * { observation_id, decision: 'kept' | 'changed', response?, instruction? }. Retenir rouvre le contrôle.
 */
export async function decideObservation(admin: SupabaseClient, callerId: string, payload: Record<string, unknown>): Promise<Response> {
  const { observation_id, decision } = payload
  if (typeof observation_id !== 'string' || (decision !== 'kept' && decision !== 'changed')) return refuse('observation_id et decision requis', 400)
  const response = typeof payload.response === 'string' ? payload.response.trim() : ''
  const instruction = typeof payload.instruction === 'string' ? payload.instruction.trim() : ''
  if (response.length > MAX_TEXT || instruction.length > MAX_TEXT) return refuse(`Votre texte dépasse ${MAX_TEXT} caractères.`, 400)
  const change = decision === 'changed'
  if (change && !instruction) return refuse('Dites à l’auditeur ce qu’il doit corriger.', 400)

  const { data: observation, error: readError } = await admin.from('result_contests')
    .select('id, mission_id, assessment_id').eq('id', observation_id).maybeSingle()
  if (readError) { console.error('observation:', readError.message); return refuse(CHECK_FAILED, 500) }
  if (!observation) return refuse('Observation introuvable', 404)
  const [{ data: mission, error: missionError }, { data: assessment, error: assessmentError }] = await Promise.all([
    admin.from('missions').select('id, name, cabinet_id, client_id, lead_auditor_id, associate_id, status').eq('id', observation.mission_id).maybeSingle(),
    admin.from('control_assessments').select('id, auditor_id, control:controls(code)').eq('id', observation.assessment_id).maybeSingle(),
  ])
  if (missionError || assessmentError) { console.error('observation lecture:', missionError?.message ?? assessmentError?.message); return refuse(CHECK_FAILED, 500) }
  if (!mission || !assessment) return refuse('Observation introuvable', 404)
  if (mission.lead_auditor_id !== callerId && mission.associate_id !== callerId) return refuse('Seuls le chef de mission et l’associé répondent aux observations.', 403)
  if (mission.status !== 'client_review') return refuse('Cette mission n’est plus à l’étape des observations du client.', 409)

  const { data: decided, error } = await admin.rpc('decide_observation', {
    p_observation: observation.id, p_user: callerId, p_change: change, p_response: response || null, p_instruction: instruction || null,
  })
  if (error) { console.error('decide_observation:', error.message); return refuse('Votre décision n’a pas pu être enregistrée.', 500) }
  if (decided !== true) return refuse('Cette observation a déjà reçu une réponse. Rechargez la page.', 409)

  // Relation imbriquée non typée : forme fixée par le select ci-dessus.
  const code = (assessment.control as unknown as { code?: string } | null)?.code ?? ''
  await logActivity(admin, {
    organizationId: mission.cabinet_id, actorUserId: callerId, action: `observation.${decision}`,
    targetType: 'assessment', targetId: assessment.id, targetLabel: code,
    summary: change ? `Observation retenue, contrôle ${code} rouvert` : `Conclusion maintenue, contrôle ${code}`,
  })
  if (change) {
    await notify(admin, {
      userId: assessment.auditor_id ?? '', type: 'rejection', title: `Contrôle à corriger : ${code}`, body: instruction,
      link: `/missions/${mission.id}`, metadata: { mission_id: mission.id, assessment_id: assessment.id },
    })
  }
  await informContacts(admin, mission, ['contributor', 'approver'], { kind: change ? 'reopened' : 'kept', assessmentId: assessment.id, code })
  return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}
