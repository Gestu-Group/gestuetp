import { createClient } from 'npm:@supabase/supabase-js@2'
import { isMissionApprover, recordClientValidated } from '../_shared/client-approvers.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHANGED_MEANWHILE, CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'
import { mfaRefusal } from '../_shared/mfa.ts'
import { notifyMany } from '../_shared/notify.ts'

const MAX_COMMENT = 2000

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
    const payload = await req.json() as {
      assessment_id: string
      decision: 'approved' | 'rejected'
      comment: string | null
      with_reserve?: boolean
      /** Dernière contestation affichée à l'approbateur, ou null. */
      seen_contest_id?: string | null
    }
    const { assessment_id, decision } = payload
    const comment = typeof payload.comment === 'string' ? payload.comment.trim() : ''
    const withReserve = decision === 'approved' && payload.with_reserve === true

    if (!assessment_id || (decision !== 'approved' && decision !== 'rejected')) {
      return new Response(
        JSON.stringify({ error: 'assessment_id et decision requis' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (comment.length > MAX_COMMENT) return refuse(`Votre texte dépasse ${MAX_COMMENT} caractères.`, 400)
    if (withReserve && !comment) return refuse('Expliquez votre réserve pour valider ce résultat.', 400)
    if (decision === 'rejected' && !comment) {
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
        JSON.stringify({ error: 'Accès interdit — réservé au client de la mission' }),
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

    // Décision réservée aux approbateurs de cette mission (cf. migration 00086)
    if (!(await isMissionApprover(supabaseAdmin, callerProfile.id, mission))) {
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

    // Une réserve clôt un désaccord : le client a contesté et l'équipe a répondu.
    if (withReserve) {
      const { data: answered, error: contestError } = await supabaseAdmin
        .from('result_contests')
        .select('id')
        .eq('assessment_id', assessment_id)
        .not('response', 'is', null)
        .limit(1)
      if (contestError) {
        console.error('client-review contests:', contestError.message)
        return refuse(CHECK_FAILED, 500)
      }
      if (!answered || answered.length === 0) {
        return refuse('Une réserve s’ajoute seulement après une contestation à laquelle l’équipe d’audit a répondu.', 400)
      }
    }

    // Statut, trace et copie du résultat contesté changent ensemble, ou pas du tout. Refus si l'équipe
    // a renvoyé une autre version que celle affichée à l'approbateur.
    const { data: decided, error: decideError } = await supabaseAdmin.rpc('decide_client_result', {
      p_assessment: assessment_id,
      p_user: callerProfile.id,
      p_approve: decision === 'approved',
      p_comment: comment || null,
      p_reserve: withReserve,
      p_seen: payload.seen_contest_id ?? null,
    })
    if (decideError) {
      console.error('client-review decide:', decideError.message)
      return refuse('Erreur lors de la validation', 500)
    }
    if (decided !== true) return refuse(CHANGED_MEANWHILE, 409)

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
      await recordClientValidated(supabaseAdmin, mission, callerProfile.id)
    }

    // Notifier l'équipe d'audit de la réponse client (in-app, fail-soft). Une contestation prévient
    // aussi l'auditeur du contrôle : c'est lui qui le corrige.
    const rejected = decision === 'rejected'
    // Relation imbriquée non typée : forme fixée par le select ci-dessus.
    const code = (assessment.control as unknown as { code?: string } | null)?.code
    const label = code ? `Résultat ${code}` : 'Résultat'
    await notifyMany(supabaseAdmin, [mission.lead_auditor_id, mission.associate_id, rejected ? assessment.auditor_id : null], {
      type: 'client_response',
      title: rejected ? `${label} contesté par le client` : `${label} validé ${withReserve ? 'avec réserve ' : ''}par le client`,
      body: rejected
        ? `Répondez au client et corrigez si besoin, puis soumettez de nouveau. Motif : ${comment}`
        : withReserve ? `Réserve : ${comment}` : 'Le client a validé un résultat.',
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
