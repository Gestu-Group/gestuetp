import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { CHANGED_MEANWHILE, refuse } from '../_shared/mission-steps.ts'
import { mfaRefusal } from '../_shared/mfa.ts'
import { notifyMany } from '../_shared/notify.ts'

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
      .select('id, organization_id, is_active, role')
      .eq('auth_id', caller.id)
      .single()

    if (!callerProfile) {
      return new Response(
        JSON.stringify({ error: 'Profil introuvable' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Un compte désactivé conserve un JWT valide jusqu'à expiration : on refuse
    // explicitement l'action (cohérent avec close-mission / manage-member).
    if (!callerProfile.is_active) {
      return new Response(
        JSON.stringify({ error: 'Compte désactivé' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Parser le payload
    const { assessment_id, decision, comment } = await req.json() as {
      assessment_id: string
      decision: 'approved' | 'rejected'
      comment: string | null
    }

    if (!assessment_id || !decision) {
      return new Response(
        JSON.stringify({ error: 'assessment_id et decision requis' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (decision === 'rejected' && (!comment || comment.trim().length === 0)) {
      return new Response(
        JSON.stringify({ error: 'Un commentaire est obligatoire pour un rejet' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Charger l'assessment et la mission
    const { data: assessment } = await supabaseAdmin
      .from('control_assessments')
      .select('id, mission_id, status, auditor_id, control:controls(code)')
      .eq('id', assessment_id)
      .single()

    if (!assessment) {
      return new Response(
        JSON.stringify({ error: 'Assessment introuvable' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Verifier que l'appelant est du côté client de la mission
    const { data: mission } = await supabaseAdmin
      .from('missions')
      .select('id, cabinet_id, client_id, status, lead_auditor_id, associate_id')
      .eq('id', assessment.mission_id)
      .single()

    // Un contact invité par le cabinet y est rattaché : son lien avec le client passe par sa fiche contact.
    const isInvitedContact = callerProfile.role === 'client'
    if (!mission || (!isInvitedContact && mission.client_id !== callerProfile.organization_id)) {
      return new Response(
        JSON.stringify({ error: 'Accès interdit : réservé au client de la mission' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // La mission doit être explicitement en phase de validation client.
    // (Le statut d'évaluation `in_review` est réutilisé pour la revue interne ;
    // sans cette borne, le client agirait sur des évaluations non finalisées.)
    if (mission.status !== 'client_review') {
      return new Response(
        JSON.stringify({ error: 'La mission n’est pas en phase de validation client' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Verifier que l'appelant est explicitement Approbateur sur cette mission
    // (cf. migration 00086 - la signature client_review est approver-only)
    // deno-lint-ignore no-explicit-any
    const { data: accessRows } = await (supabaseAdmin
      .from('client_mission_access') as any)
      .select('permission, client_portal_contacts!inner(user_id, client_org_id)')
      .eq('mission_id', assessment.mission_id)
      .eq('client_portal_contacts.user_id', callerProfile.id)
      .eq('client_portal_contacts.client_org_id', mission.client_id)
      .eq('permission', 'approver')
      .limit(1)

    if (!accessRows || accessRows.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Permission Approbateur requise pour valider ce contrôle' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Verifier que le statut permet la revue client
    if (assessment.status !== 'in_review') {
      return new Response(
        JSON.stringify({ error: 'Ce contrôle n\'est pas en attente de validation client' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Appliquer la decision
    // Rejet client : retour en brouillon pour que l'auditeur corrige (Phase 4)
    const newStatus = decision === 'approved' ? 'approved' : 'draft'

    const { data: updated, error: updateError } = await supabaseAdmin
      .from('control_assessments')
      .update({ status: newStatus })
      .eq('id', assessment_id)
      .eq('status', 'in_review')
      .select('id')

    if (updateError) {
      console.error('client-review update:', updateError.message)
      return new Response(
        JSON.stringify({ error: 'Erreur lors de la validation' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!updated || updated.length === 0) return refuse(CHANGED_MEANWHILE, 409)

    // Pas de décision du client sans trace : en cas d'échec, le contrôle attend de nouveau sa réponse.
    const { error: valError } = await supabaseAdmin
      .from('assessment_validations')
      .insert({
        assessment_id,
        stage: 'client_review',
        decision,
        comment: comment || null,
        validated_by: callerProfile.id,
      })
    if (valError) {
      console.error('client-review validation:', valError.message)
      const { error: undoError } = await supabaseAdmin
        .from('control_assessments')
        .update({ status: 'in_review' })
        .eq('id', assessment_id)
        .eq('status', newStatus)
      if (undoError) console.error('client-review undo:', undoError.message)
      return refuse('Erreur lors de la validation', 500)
    }

    // Événement de mission (RFC UX Lot 5) : rejet → toujours ; validation → seulement
    // quand plus aucun contrôle n'est en attente de validation client (mission validée).
    const cabinetId = (mission as { cabinet_id: string }).cabinet_id
    if (decision === 'rejected') {
      await supabaseAdmin.from('mission_status_events').insert({
        mission_id: assessment.mission_id,
        organization_id: cabinetId,
        event_type: 'client_rejected',
        actor_user_id: callerProfile.id,
        reason: comment || null,
        metadata: { assessment_id },
      })
    } else {
      const { data: remaining, error: remainingError } = await supabaseAdmin
        .from('control_assessments')
        .select('id')
        .eq('mission_id', assessment.mission_id)
        .neq('status', 'approved')
        .limit(1)
      if (remainingError) console.error('client-review remaining:', remainingError.message)
      if (remaining && remaining.length === 0) {
        await supabaseAdmin.from('mission_status_events').insert({
          mission_id: assessment.mission_id,
          organization_id: cabinetId,
          event_type: 'client_validated',
          actor_user_id: callerProfile.id,
        })
      }
    }

    // Notifier l'équipe d'audit de la réponse client (in-app, fail-soft). Une contestation prévient
    // aussi l'auditeur du contrôle : c'est lui qui le corrige.
    const rejected = decision === 'rejected'
    // Relation imbriquée non typée : forme fixée par le select ci-dessus.
    const code = (assessment.control as unknown as { code?: string } | null)?.code
    const label = code ? `Résultat ${code}` : 'Résultat'
    await notifyMany(supabaseAdmin, [mission.lead_auditor_id, mission.associate_id, rejected ? assessment.auditor_id : null], {
      type: 'client_response',
      title: rejected ? `${label} contesté par le client` : `${label} validé par le client`,
      body: rejected
        ? `À corriger ou à compléter, puis à soumettre de nouveau. Motif : ${comment}`
        : 'Le client a validé un résultat.',
      link: `/missions/${assessment.mission_id}`,
      metadata: { mission_id: assessment.mission_id, assessment_id },
    })

    return new Response(
      JSON.stringify({ success: true, new_status: decision === 'approved' ? 'approved' : 'draft' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    console.error('client-review unexpected:', err)
    return new Response(
      JSON.stringify({ error: 'Erreur interne' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
