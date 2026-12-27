import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'
import { mfaRefusal } from '../_shared/mfa.ts'
import { findClientApprovers, informClientApprovers, type ClientApprover } from '../_shared/client-approvers.ts'

const NO_APPROVER = 'Aucun approbateur ne peut valider les résultats côté client. Dans l’étape Cadrage, cliquez sur « Inviter au portail » et donnez le rôle « Approbateur » à un contact, puis réessayez.'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Non autorisé' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const token = authHeader.replace('Bearer ', '')
    const mfaDenied = mfaRefusal(token, corsHeaders)
    if (mfaDenied) return mfaDenied
    const { data: { user: caller }, error: authError } = await supabaseAdmin.auth.getUser(token)
    if (authError || !caller) {
      return new Response(
        JSON.stringify({ error: 'Non autorisé' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const { data: callerProfile } = await supabaseAdmin
      .from('users')
      .select('id, first_name, last_name, is_active')
      .eq('auth_id', caller.id)
      .single()

    if (!callerProfile || !callerProfile.is_active) {
      return new Response(
        JSON.stringify({ error: 'Profil introuvable' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Parser le payload
    const { mission_id, assessment_ids, comment } = await req.json() as {
      mission_id: string
      assessment_ids?: string[]
      comment?: string | null
    }

    if (!mission_id) {
      return new Response(
        JSON.stringify({ error: 'mission_id requis' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Verifier que l'appelant est chef de mission ou associé
    const { data: mission } = await supabaseAdmin
      .from('missions')
      .select('id, name, cabinet_id, client_id, lead_auditor_id, associate_id, status, is_demo, workflow_version, kind, workflow_disabled_steps')
      .eq('id', mission_id)
      .single()

    if (!mission) {
      return new Response(
        JSON.stringify({ error: 'Mission introuvable' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Garde-fou (RFC 0009) : refuser si le parcours de la mission ne comporte pas
    // l'étape « Validation client » (moteur contrôle, supervision continue, ou
    // désélectionnée par le template). Empêche de pousser la mission dans un statut
    // correspondant à une phase absente de son parcours (mission bloquée).
    const m = mission as { workflow_version?: string | null; kind?: string | null; workflow_disabled_steps?: string[] | null }
    const hasClientReview = m.workflow_version !== 'controle'
      && m.kind !== 'continuous_supervision'
      && !(m.workflow_disabled_steps ?? []).includes('client_review')
    if (!hasClientReview) {
      return new Response(
        JSON.stringify({ error: 'Cette mission ne requiert pas de validation client ; clôturez-la directement.' }),
        { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (mission.lead_auditor_id !== callerProfile.id && mission.associate_id !== callerProfile.id) {
      return new Response(
        JSON.stringify({ error: 'Accès interdit' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (mission.status !== 'internal_review') {
      return refuse('La mission doit être en revue interne pour être envoyée au client.', 409)
    }
    const { data: pending, error: pendingError } = await supabaseAdmin
      .from('control_assessments')
      .select('id')
      .eq('mission_id', mission_id)
      .neq('status', 'approved')
      .limit(1)
    if (pendingError) {
      console.error('send-to-client pending:', pendingError.message)
      return refuse(CHECK_FAILED, 500)
    }
    if (pending.length > 0) {
      return refuse('Tous les contrôles doivent être approuvés avant l\'envoi au client.', 409)
    }

    // Sans approbateur, personne ne pourrait répondre et la mission resterait bloquée.
    let approvers: ClientApprover[]
    try {
      approvers = await findClientApprovers(supabaseAdmin, mission)
    } catch (err) {
      console.error('send-to-client approvers:', err instanceof Error ? err.message : err)
      return refuse(CHECK_FAILED, 500)
    }
    // Une mission de démonstration n'a pas de vrai client.
    if (approvers.length === 0 && !mission.is_demo) return refuse(NO_APPROVER, 409)

    // La mission d'abord : dès cet instant, l'équipe ne peut plus se prononcer à la place du client.
    const { data: moved, error: moveError } = await supabaseAdmin
      .from('missions')
      .update({ status: 'client_review' })
      .eq('id', mission_id)
      .eq('status', 'internal_review')
      .select('id')
    if (moveError) {
      console.error('send-to-client mission:', moveError.message)
      return refuse('Erreur lors de l\'envoi au client', 500)
    }
    if (!moved || moved.length === 0) return refuse('La mission vient de changer d\'étape. Rechargez la page.', 409)

    // Mettre le statut en in_review (le client va le revoir)
    let sending = supabaseAdmin
      .from('control_assessments')
      .update({ status: 'in_review' })
      .eq('mission_id', mission_id)
      .eq('status', 'approved')
    if (assessment_ids && assessment_ids.length > 0) sending = sending.in('id', assessment_ids)
    const { data: sent, error: updateError } = await sending.select('id')

    if (updateError || !sent || sent.length === 0) {
      if (updateError) console.error('send-to-client update:', updateError.message)
      const { error: undoError } = await supabaseAdmin
        .from('missions')
        .update({ status: 'internal_review' })
        .eq('id', mission_id)
        .eq('status', 'client_review')
      if (undoError) console.error('send-to-client undo:', undoError.message)
      return updateError
        ? refuse('Erreur lors de l\'envoi au client', 500)
        : refuse('Aucun contrôle approuvé à envoyer au client', 400)
    }
    const ids = (sent as Array<{ id: string }>).map((a) => a.id)

    // Événement de mission : envoi au client (persiste enfin le commentaire).
    const { error: eventError } = await supabaseAdmin
      .from('mission_status_events')
      .insert({
        mission_id,
        organization_id: (mission as { cabinet_id: string }).cabinet_id,
        event_type: 'sent_to_client',
        actor_user_id: callerProfile.id,
        actor_label: `${callerProfile.first_name} ${callerProfile.last_name}`,
        reason: comment && comment.trim().length > 0 ? comment.trim() : null,
        from_status: 'internal_review',
        to_status: 'client_review',
        metadata: { count: ids.length },
      })
    if (eventError) console.error('send-to-client event:', eventError.message)

    await informClientApprovers(supabaseAdmin, mission, approvers, { kind: 'sent', count: ids.length })

    return new Response(
      JSON.stringify({ success: true, count: ids.length }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    console.error('send-to-client-review unexpected:', err)
    return new Response(
      JSON.stringify({ error: 'Erreur interne' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
