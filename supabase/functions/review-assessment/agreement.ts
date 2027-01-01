import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { logActivity } from '../_shared/audit-log.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'
import { notify } from '../_shared/notify.ts'

const MAX_COMMENT = 2000
/** Réponses de request_review_agreement et give_review_agreement (00425). */
const REFUSED: Record<string, string> = {
  step: 'L’accord se donne pendant la revue interne.',
  associate: 'Désignez un associé pour cette mission : c’est lui qui donne son accord.',
  already: 'C’est déjà fait. Rechargez la page.',
  controls: 'Des contrôles restent à valider ou à corriger.',
  changed: 'Les résultats ont changé depuis votre lecture. Rechargez la page.',
}

/**
 * Accord de l'associé sur l'ensemble des résultats : { mission_id, agreement: 'request' } par le chef de mission,
 * { mission_id, agreement: 'give', controls, score, comment? } par l'associé, avec ce qu'il a lu.
 */
export async function handleAgreement(admin: SupabaseClient, callerId: string, payload: Record<string, unknown>): Promise<Response> {
  const { mission_id, agreement, controls, score } = payload
  if (typeof mission_id !== 'string' || (agreement !== 'request' && agreement !== 'give')) return refuse('mission_id et agreement requis', 400)
  const comment = typeof payload.comment === 'string' ? payload.comment.trim() : ''
  if (comment.length > MAX_COMMENT) return refuse(`Votre commentaire dépasse ${MAX_COMMENT} caractères.`, 400)
  const giving = agreement === 'give'
  if (giving && (!Number.isInteger(controls) || !(score === null || Number.isInteger(score)))) return refuse('controls et score requis', 400)

  const { data: mission, error: readError } = await admin.from('missions').select('id, name, cabinet_id, lead_auditor_id, associate_id').eq('id', mission_id).maybeSingle()
  if (readError) { console.error('agreement mission:', readError.message); return refuse(CHECK_FAILED, 500) }
  if (!mission) return refuse('Mission introuvable', 404)
  if (giving && mission.associate_id !== callerId) return refuse('Seul l’associé de la mission donne son accord.', 403)
  if (!giving && mission.lead_auditor_id !== callerId) return refuse('Seul le chef de mission demande l’accord.', 403)

  const { data: outcome, error } = giving
    ? await admin.rpc('give_review_agreement', { p_mission: mission.id, p_user: callerId, p_comment: comment || null, p_controls: controls, p_score: score })
    : await admin.rpc('request_review_agreement', { p_mission: mission.id, p_user: callerId })
  if (error) { console.error('agreement:', error.message); return refuse(giving ? 'Votre accord n’a pas pu être enregistré.' : 'Votre demande n’a pas pu être envoyée.', 500) }
  if (outcome !== 'ok') return refuse(REFUSED[String(outcome)] ?? CHECK_FAILED, 409)

  await logActivity(admin, {
    organizationId: mission.cabinet_id, actorUserId: callerId, action: giving ? 'mission.agreement_given' : 'mission.agreement_requested',
    targetType: 'mission', targetId: mission.id, targetLabel: mission.name,
    summary: giving ? 'Accord de l’associé sur les résultats' : 'Accord demandé à l’associé', metadata: giving ? { controls, score } : {},
  })
  await notify(admin, {
    userId: (giving ? mission.lead_auditor_id : mission.associate_id) ?? '', type: giving ? 'approval' : 'submission',
    title: giving ? 'L’associé a donné son accord' : 'Votre accord est demandé',
    body: giving ? `Les résultats de « ${mission.name} » sont approuvés.${comment ? ` ${comment}` : ''}` : `Relisez les résultats de « ${mission.name} », puis donnez votre accord.`,
    link: `/missions/${mission.id}?tab=internal_review`, metadata: { mission_id: mission.id },
  })
  return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}
