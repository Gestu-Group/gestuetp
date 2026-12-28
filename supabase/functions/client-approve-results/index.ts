import { createClient } from 'npm:@supabase/supabase-js@2'
import { authenticateCaller } from '../_shared/auth.ts'
import { isMissionApprover, recordClientValidated } from '../_shared/client-approvers.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHANGED_MEANWHILE, refuse } from '../_shared/mission-steps.ts'
import { notifyMany } from '../_shared/notify.ts'

const MAX_RESULTS = 500

/**
 * Validation groupée par le client : { mission_id, assessment_ids }.
 * La base écarte les résultats avec un écart, déjà contestés ou déjà traités ; la réponse dit
 * lesquels ont été validés.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)
    const caller = auth.profile

    const { mission_id, assessment_ids } = await req.json() as { mission_id?: unknown; assessment_ids?: unknown }
    if (typeof mission_id !== 'string' || !Array.isArray(assessment_ids) || assessment_ids.length === 0) {
      return refuse('mission_id et assessment_ids requis', 400)
    }
    if (assessment_ids.length > MAX_RESULTS) return refuse(`${MAX_RESULTS} résultats au maximum par validation.`, 400)
    const ids = [...new Set(assessment_ids.map(String))]

    const { data: mission } = await admin
      .from('missions')
      .select('id, cabinet_id, client_id, status, lead_auditor_id, associate_id')
      .eq('id', mission_id)
      .single()
    if (!mission || (caller.role !== 'client' && mission.client_id !== caller.organization_id)) {
      return refuse('Accès interdit : réservé au client de la mission', 403)
    }
    if (!(await isMissionApprover(admin, caller.id, mission))) {
      return refuse('Permission Approbateur requise pour valider ces résultats', 403)
    }
    if (mission.status !== 'client_review') return refuse('La mission n’est pas en phase de validation client', 409)

    const { data, error } = await admin.rpc('approve_client_results', { p_mission: mission_id, p_user: caller.id, p_ids: ids })
    if (error) {
      console.error('client-approve-results:', error.message)
      return refuse('Erreur lors de la validation', 500)
    }
    const approved = (data ?? []) as string[]
    if (approved.length === 0) return refuse(CHANGED_MEANWHILE, 409)

    await recordClientValidated(admin, mission, caller.id)
    const many = approved.length > 1
    await notifyMany(admin, [mission.lead_auditor_id, mission.associate_id], {
      type: 'client_response',
      title: many ? `${approved.length} résultats validés par le client` : 'Résultat validé par le client',
      body: many ? 'Le client a validé ensemble des résultats sans écart.' : 'Le client a validé un résultat.',
      link: `/missions/${mission_id}`,
      metadata: { mission_id },
    })

    return new Response(
      JSON.stringify({ success: true, approved_ids: approved, skipped_count: ids.length - approved.length }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err) {
    console.error('client-approve-results unexpected:', err instanceof Error ? err.message : err)
    return refuse('Erreur interne', 500)
  }
})
