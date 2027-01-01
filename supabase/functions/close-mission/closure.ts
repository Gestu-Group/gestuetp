import { CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'
import { notify } from '../_shared/notify.ts'
import { type ClosureContext, done, logMission } from './context.ts'

const MAX_NOTE = 2000
/** Réponses de mission_closure_blocker et close_mission (00416). */
const BLOCKED: Record<string, string> = {
  closed: 'Cette mission est déjà clôturée.',
  step: 'Transmettez d’abord les résultats au client.',
  empty: 'Aucune évaluation à clôturer.',
  controls: 'Un contrôle est encore en cours de correction ou de relecture. La clôture sera possible une fois tous les contrôles approuvés.',
  agreement: 'L’associé doit d’abord donner son accord sur les résultats, dans la revue interne.',
  conclusion: 'Rédigez la conclusion d’audit avant la clôture.',
  changed: 'La conclusion ou les observations ont changé depuis votre lecture. Rechargez la page.',
}
const link = (missionId: string): string => `/missions/${missionId}`

/** Le chef de mission a rédigé la conclusion : l'associé la relit et clôture. */
export async function requestClosure(ctx: ClosureContext): Promise<Response> {
  const { admin, mission, callerId } = ctx
  if (!mission.associate_id) return refuse('Désignez un associé pour cette mission : c’est lui qui la clôture.', 409)
  const { data: blocker, error } = await admin.rpc('mission_closure_blocker', { p_mission: mission.id })
  if (error) { console.error('closure blocker:', error.message); return refuse(CHECK_FAILED, 500) }
  if (blocker) return refuse(BLOCKED[String(blocker)] ?? CHECK_FAILED, 409)
  const { error: saveError } = await admin.from('mission_closure_requests').upsert({
    mission_id: mission.id, requested_by: callerId, requested_at: new Date().toISOString(),
    returned_by: null, returned_at: null, return_note: null,
  })
  if (saveError) { console.error('closure request:', saveError.message); return refuse('Votre demande n’a pas pu être enregistrée.', 500) }
  await logMission(ctx, 'mission.closure_requested', 'Clôture demandée à l’associé')
  if (mission.associate_id !== callerId) {
    await notify(admin, {
      userId: mission.associate_id, type: 'mission_closure', title: 'Mission à clôturer',
      body: `La conclusion de « ${mission.name} » est prête. Relisez-la, puis clôturez la mission.`, link: link(mission.id), metadata: { mission_id: mission.id },
    })
  }
  return done()
}

/** L'associé demande une modification avant de clôturer. */
export async function returnClosure(ctx: ClosureContext, raw: unknown): Promise<Response> {
  const { admin, mission, callerId } = ctx
  const note = typeof raw === 'string' ? raw.trim() : ''
  if (!note) return refuse('Dites ce qu’il faut modifier.', 400)
  if (note.length > MAX_NOTE) return refuse(`Votre texte dépasse ${MAX_NOTE} caractères.`, 400)
  if (mission.status === 'closure') return refuse(BLOCKED.closed, 409)
  const { data: returned, error } = await admin.from('mission_closure_requests')
    .update({ requested_at: null, returned_by: callerId, returned_at: new Date().toISOString(), return_note: note })
    .eq('mission_id', mission.id).not('requested_at', 'is', null).select('mission_id')
  if (error) { console.error('closure return:', error.message); return refuse('Votre demande n’a pas pu être enregistrée.', 500) }
  if (!returned || returned.length === 0) return refuse('Aucune clôture n’est demandée. Rechargez la page.', 409)
  await logMission(ctx, 'mission.closure_returned', 'Modification demandée avant la clôture')
  await notify(admin, {
    userId: mission.lead_auditor_id ?? '', type: 'mission_closure', title: 'Clôture : modification demandée', body: note,
    link: link(mission.id), metadata: { mission_id: mission.id },
  })
  return done()
}

/** Clôture par l'associé. Le rapport s'enregistre ensuite : son échec ne rouvre pas la mission. */
export async function closeMission(ctx: ClosureContext, payload: Record<string, unknown>): Promise<Response> {
  const { admin, mission, callerId } = ctx
  const { conclusion, comment, unexamined } = payload
  if (typeof conclusion !== 'string' || !Array.isArray(unexamined) || unexamined.some((id) => typeof id !== 'string')) return refuse('conclusion et unexamined requis', 400)
  const { data: outcome, error } = await admin.rpc('close_mission', {
    p_mission: mission.id, p_user: callerId, p_conclusion: conclusion, p_comment: typeof comment === 'string' ? comment : null, p_unexamined: unexamined,
  })
  if (error) { console.error('close_mission:', error.message); return refuse('Erreur lors de la clôture', 500) }
  if (outcome !== 'ok') return refuse(BLOCKED[String(outcome)] ?? CHECK_FAILED, 409)

  await logMission(ctx, 'mission.closed', 'Mission clôturée', { conclusion, unexamined_observations: unexamined.length })
  // Constats inscrits au registre de risque, si l'organisation l'a choisi (vérifié par la base). Non bloquant.
  const { error: promoteError } = await admin.rpc('auto_promote_mission_findings', { p_mission_id: mission.id })
  if (promoteError) console.error('close-mission auto-promote:', promoteError.message)
  // Revue périodique : prochaine échéance de cet assujetti sur ce référentiel. Non bloquant.
  if (mission.client_id && mission.framework_id) {
    const { error: rollError } = await admin.rpc('roll_assujetti_review', {
      p_org: mission.client_id, p_framework: mission.framework_id, p_mission: mission.id, p_closed_at: new Date().toISOString(),
    })
    if (rollError) console.error('close-mission roll review:', rollError.message)
  }
  if (mission.lead_auditor_id !== callerId) {
    await notify(admin, {
      userId: mission.lead_auditor_id ?? '', type: 'mission_closure', title: 'Mission clôturée',
      body: `« ${mission.name} » a été clôturée par l’associé.`, link: link(mission.id), metadata: { mission_id: mission.id },
    })
  }
  return done()
}
