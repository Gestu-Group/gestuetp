import { createClient } from 'npm:@supabase/supabase-js@2'
import { logActivity } from '../_shared/audit-log.ts'
import { authenticateCaller } from '../_shared/auth.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'

const MAX_RETURNS = 300
const MAX_TEXT = 2000
const REFUSED: Record<string, { message: string; status: number }> = {
  forbidden: { message: 'Seuls le chef de mission et l’associé renvoient un contrôle.', status: 403 },
  step: { message: 'Les contrôles de cette mission ne peuvent plus être renvoyés à cette étape.', status: 409 },
  changed: { message: 'Un de ces contrôles a changé entre-temps. Rechargez la page, puis recommencez.', status: 409 },
}

/** Lit la liste des contrôles à renvoyer, ou le message de refus. */
function readReturns(value: unknown): { assessment_id: string; comment: string }[] | string {
  // Ancien écran resté ouvert : il renvoyait toute la mission.
  if (!Array.isArray(value) || value.length === 0) return 'Choisissez les contrôles à renvoyer. Si vous ne voyez pas cette liste, rechargez la page.'
  if (value.length > MAX_RETURNS) return `Renvoyez ${MAX_RETURNS} contrôles au plus à la fois.`
  const returns = []
  for (const item of value) {
    const { assessment_id, comment } = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>
    const text = typeof comment === 'string' ? comment.trim() : ''
    if (typeof assessment_id !== 'string' || !assessment_id) return 'Contrôle inconnu.'
    if (!text) return 'Dites ce qu’il faut corriger pour chaque contrôle.'
    if (text.length > MAX_TEXT) return `Un de vos messages dépasse ${MAX_TEXT} caractères.`
    returns.push({ assessment_id, comment: text })
  }
  return returns
}

/** Renvoie des contrôles précis à leur auditeur : { mission_id, returns: [{ assessment_id, comment }] }. La mission garde son étape. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)
    const caller = auth.profile
    if (caller.role === 'client') return refuse('Accès interdit', 403)

    const { mission_id, returns: raw } = await req.json() as Record<string, unknown>
    if (typeof mission_id !== 'string' || !mission_id) return refuse('mission_id requis', 400)

    const { data: mission, error } = await admin.from('missions').select('id, name, cabinet_id, lead_auditor_id, associate_id').eq('id', mission_id).maybeSingle()
    if (error) { console.error('return-to-fieldwork mission:', error.message); return refuse(CHECK_FAILED, 500) }
    if (!mission) return refuse('Mission introuvable', 404)
    if (mission.lead_auditor_id !== caller.id && mission.associate_id !== caller.id) return refuse(REFUSED.forbidden.message, 403)
    const returns = readReturns(raw)
    if (typeof returns === 'string') return refuse(returns, 400)

    // La base vérifie l'étape et les statuts sous verrou, garde les motifs et prévient les personnes concernées.
    const { data: outcome, error: returnError } = await admin.rpc('return_controls', { p_mission: mission.id, p_user: caller.id, p_returns: returns })
    if (returnError) { console.error('return_controls:', returnError.message); return refuse('Les contrôles n’ont pas pu être renvoyés.', 500) }
    if (outcome !== 'ok') {
      const refused = REFUSED[String(outcome)]
      return refused ? refuse(refused.message, refused.status) : refuse(CHECK_FAILED, 500)
    }
    await logActivity(admin, {
      organizationId: mission.cabinet_id, actorUserId: caller.id, action: 'assessment.returned', targetType: 'mission', targetId: mission.id, targetLabel: mission.name,
      summary: returns.length === 1 ? 'Un contrôle renvoyé pour correction' : `${returns.length} contrôles renvoyés pour correction`,
      metadata: { assessments: returns.map((r) => r.assessment_id) },
    })
    return new Response(JSON.stringify({ success: true, count: returns.length }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (err) {
    console.error('return-to-fieldwork unexpected:', err instanceof Error ? err.message : err)
    return refuse('Erreur interne', 500)
  }
})
