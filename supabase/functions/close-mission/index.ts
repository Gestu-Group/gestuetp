import { createClient } from 'npm:@supabase/supabase-js@2'
import { authenticateCaller } from '../_shared/auth.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'
import { closeMission, requestClosure, returnClosure } from './closure.ts'
import { deliverReport, prepareReport, saveReport } from './report.ts'
import type { ClosureContext } from './context.ts'

const NOT_ASSOCIATE = 'L’associé de la mission est seul à pouvoir faire cette action.'

/**
 * Fin de mission. Le chef de mission demande la clôture, l'associé clôture puis remet le rapport.
 * { mission_id, action: 'request' }
 * { mission_id, action: 'return', note }
 * { mission_id, action: 'close', conclusion, comment, unexamined }  ce que l'associé a lu avant de confirmer ; unexamined : ids
 * { mission_id, action: 'prepare_report' } puis { action: 'save_report', path, deliver }
 * { mission_id, action: 'deliver_report' }
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)

    const payload = await req.json() as Record<string, unknown>
    if (typeof payload.mission_id !== 'string' || !payload.mission_id) return refuse('mission_id requis', 400)
    const { data: mission, error } = await admin.from('missions')
      .select('id, name, cabinet_id, client_id, framework_id, lead_auditor_id, associate_id, status, is_demo, audit_conclusion')
      .eq('id', payload.mission_id).maybeSingle()
    if (error) { console.error('close-mission mission:', error.message); return refuse(CHECK_FAILED, 500) }
    if (!mission) return refuse('Mission introuvable', 404)
    if (auth.profile.role === 'client') return refuse('Accès interdit', 403)
    const isAssociate = mission.associate_id === auth.profile.id
    if (!isAssociate && mission.lead_auditor_id !== auth.profile.id) return refuse('Seuls le chef de mission et l’associé peuvent terminer une mission.', 403)

    const ctx: ClosureContext = { admin, mission, callerId: auth.profile.id }
    if (payload.action === 'request') return await requestClosure(ctx)
    if (!isAssociate) return refuse(NOT_ASSOCIATE, 403)
    switch (payload.action) {
      case 'return': return await returnClosure(ctx, payload.note)
      case 'close': return await closeMission(ctx, payload)
      case 'prepare_report': return await prepareReport(ctx)
      case 'save_report': return await saveReport(ctx, payload)
      case 'deliver_report': return await deliverReport(ctx)
      default: return refuse('action requise', 400)
    }
  } catch (err) {
    console.error('close-mission unexpected:', err instanceof Error ? err.message : err)
    return refuse('Erreur interne', 500)
  }
})
