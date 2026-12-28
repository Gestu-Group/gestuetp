// Edge function: verify-car
// Décision de l'équipe d'audit sur une action corrective : réponse du client, preuve, ou clôture sans preuve.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { logActivity } from '../_shared/audit-log.ts'
import { authenticateCaller } from '../_shared/auth.ts'
import { DEFAULT_RESPONSE_DAYS, informClientOfActions, MAX_TEXT, personName } from '../_shared/client-actions.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'

const DECISIONS = {
  accept: 'accepted', reject: 'rejected', request_precision: 'precision',
  accept_proof: 'proof_accepted', reject_proof: 'proof_rejected', close_without_proof: 'closed_without_proof',
} as const
/** Sans texte obligatoire : les autres décisions s'expliquent au client. */
const AGREEMENTS: VerifyAction[] = ['accept', 'accept_proof']
type VerifyAction = keyof typeof DECISIONS
const isAction = (value: unknown): value is VerifyAction => typeof value === 'string' && Object.hasOwn(DECISIONS, value)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)
    const caller = auth.profile

    const { car_id, action, comment: raw, seen_at } = await req.json() as { car_id?: unknown; action?: unknown; comment?: unknown; seen_at?: unknown }
    if (typeof car_id !== 'string' || !car_id) return refuse('car_id et action requis', 400)
    if (!isAction(action)) return refuse('action invalide', 400)
    // La personne se prononce sur ce qu'elle a lu, jamais sur une réponse ou une preuve arrivée depuis.
    if (typeof seen_at !== 'string' || !seen_at) return refuse('Rechargez la page avant de vous prononcer.', 400)
    const comment = typeof raw === 'string' ? raw.trim() : ''
    if (!AGREEMENTS.includes(action) && comment.length < 5) return refuse('Commentaire requis (min. 5 caractères)', 400)
    if (comment.length > MAX_TEXT) return refuse(`Votre texte dépasse ${MAX_TEXT} caractères.`, 400)

    const { data: car, error: carError } = await admin
      .from('corrective_action_requests').select('id, code, mission_id').eq('id', car_id).maybeSingle()
    if (carError) { console.error('verify-car action:', carError.message); return refuse(CHECK_FAILED, 500) }
    if (!car?.mission_id) return refuse('Action introuvable', 404)
    const { data: mission, error: missionError } = await admin
      .from('missions').select('id, name, cabinet_id, client_id, lead_auditor_id, associate_id').eq('id', car.mission_id).maybeSingle()
    if (missionError) { console.error('verify-car mission:', missionError.message); return refuse(CHECK_FAILED, 500) }
    if (!mission) return refuse('Mission introuvable', 404)
    if (caller.role === 'client' || (mission.lead_auditor_id !== caller.id && mission.associate_id !== caller.id)) {
      return refuse("Seuls le chef de mission et l'associé se prononcent sur une action.", 403)
    }

    const { data: profile } = await admin.from('users').select('first_name, last_name').eq('id', caller.id).maybeSingle()
    const { data: decided, error } = await admin.rpc('decide_action', {
      p_action: car.id, p_user: caller.id, p_name: personName(profile),
      p_decision: DECISIONS[action], p_comment: comment || null, p_response_days: DEFAULT_RESPONSE_DAYS,
      p_seen: seen_at,
    })
    if (error) { console.error('verify-car:', error.message); return refuse('Mise à jour impossible', 500) }
    if (decided !== true) return refuse("Cette action a changé ou a déjà reçu une décision. Rechargez la page.", 409)

    await logActivity(admin, {
      organizationId: mission.cabinet_id, actorUserId: caller.id,
      action: `action_plan.${DECISIONS[action]}`, targetType: 'action_plan', targetId: car.id, targetLabel: car.code,
      summary: `Décision sur l'action corrective ${car.code}`,
    })
    if (mission.client_id) {
      const decision = DECISIONS[action]
      await informClientOfActions(admin, mission, decision === 'accepted' || decision === 'proof_accepted'
        ? { kind: decision, actionId: car.id, code: car.code }
        : { kind: decision, actionId: car.id, code: car.code, comment })
    }
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (err) {
    console.error('verify-car unexpected:', err instanceof Error ? err.message : err)
    return refuse('Erreur interne', 500)
  }
})
