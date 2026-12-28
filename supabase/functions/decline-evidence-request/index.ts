import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { hasMissionRole } from '../_shared/client-approvers.ts'
import { ACTION_ROLES } from '../_shared/client-actions.ts'
import { CHECK_FAILED, MISSION_CLOSED } from '../_shared/mission-steps.ts'
import { mfaRefusal } from '../_shared/mfa.ts'
import { notifyMany } from '../_shared/notify.ts'

/**
 * Edge Function : decline-evidence-request
 *
 * Permet à un contact du portail client (contributor ou approver de la mission)
 * de déclarer ne pas pouvoir fournir un document demandé. Met la demande à
 * status='declined_by_client' avec motif et justification.
 *
 * Permet aussi d'annuler la déclaration tant que l'auditeur n'a pas tranché
 * (action='cancel') : la demande revient à l'état qu'elle avait.
 *
 * Sécurité :
 *  - caller dans le cabinet client de la mission
 *  - cma.permission IN ('contributor','approver')
 *  - decline_reason ∈ {inexistant, non_applicable, confidentialite}
 *  - justification mandatory si reason != inexistant
 */

interface Payload {
  evidence_request_id: string
  action: 'decline' | 'cancel'
  reason?: 'inexistant' | 'non_applicable' | 'confidentialite'
  justification?: string
}

const REQUEST_CHANGED = 'Cette demande vient de changer. Rechargez la page.'
const MAX_TEXT = 2000
const VALID_REASONS = new Set(['inexistant', 'non_applicable', 'confidentialite'])

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return jsonResponse({ error: 'Non autorisé' }, 401)

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const token = authHeader.replace('Bearer ', '').trim()
    const mfaDenied = mfaRefusal(token, corsHeaders)
    if (mfaDenied) return mfaDenied
    const { data: { user: caller }, error: authError } = await admin.auth.getUser(token)
    if (authError || !caller) return jsonResponse({ error: 'Non autorisé' }, 401)

    const { data: callerProfile } = await admin
      .from('users')
      .select('id, role, organization_id, is_active')
      .eq('auth_id', caller.id)
      .single()

    if (!callerProfile) return jsonResponse({ error: 'Profil introuvable' }, 403)
    const cp = callerProfile as { id: string; role: string; organization_id: string; is_active: boolean }
    if (!cp.is_active) return jsonResponse({ error: 'Compte désactivé' }, 403)
    if (cp.role !== 'client') return jsonResponse({ error: 'Réservé aux contacts client' }, 403)

    const body = await req.json() as Payload
    const { evidence_request_id, action, reason, justification } = body

    if (!evidence_request_id || !action) {
      return jsonResponse({ error: 'evidence_request_id et action requis' }, 400)
    }
    if (action !== 'decline' && action !== 'cancel') {
      return jsonResponse({ error: 'action doit être decline ou cancel' }, 400)
    }

    // Charger la demande
    const { data: requestData } = await admin
      .from('mission_evidence_requests')
      .select('id, mission_id, status, auditor_decided_at, evidence_catalog(name)')
      .eq('id', evidence_request_id)
      .single()
    if (!requestData) return jsonResponse({ error: 'Demande introuvable' }, 404)
    // Relation imbriquée non typée : forme fixée par le select ci-dessus.
    const request = requestData as unknown as { id: string; mission_id: string; status: string; auditor_decided_at: string | null; evidence_catalog: { name: string } | null }

    // Contributeur ou approbateur de la mission, au nom de son client
    const { data: mission, error: missionError } = await admin
      .from('missions').select('id, status, client_id, lead_auditor_id, associate_id').eq('id', request.mission_id).maybeSingle()
    if (missionError) { console.error('[decline-evidence-request] mission:', missionError.message); return jsonResponse({ error: CHECK_FAILED }, 500) }
    if (!mission?.client_id || !(await hasMissionRole(admin, cp.id, mission, ACTION_ROLES))) {
      return jsonResponse({ error: 'Permission insuffisante sur cette mission' }, 403)
    }
    if (mission.status === 'closure') return jsonResponse({ error: MISSION_CLOSED }, 409)

    if (action === 'decline') {
      if (!reason || !VALID_REASONS.has(reason)) {
        return jsonResponse({ error: 'Motif invalide' }, 400)
      }
      const justif = typeof justification === 'string' ? justification.trim() : ''
      if (justif.length > MAX_TEXT) return jsonResponse({ error: `Votre texte dépasse ${MAX_TEXT} caractères.` }, 400)
      if ((reason === 'non_applicable' || reason === 'confidentialite') && justif.length === 0) {
        return jsonResponse({ error: 'Justification requise pour ce motif' }, 400)
      }
      // On ne peut décliner qu'une demande pending ou reissued
      if (request.status !== 'pending' && request.status !== 'reissued') {
        return jsonResponse({ error: REQUEST_CHANGED }, 409)
      }

      // deno-lint-ignore no-explicit-any
      const { data: saved, error: updateError } = await (admin.from('mission_evidence_requests') as any)
        .update({
          status: 'declined_by_client',
          decline_reason: reason,
          decline_justification: justif || null,
          declined_by: cp.id,
          declined_at: new Date().toISOString(),
          // La demande de l'équipe (auditor_*) est gardée : annuler la déclaration y ramène.
        })
        .eq('id', request.id)
        .eq('status', request.status)
        .select('id')
      if (updateError) {
        console.error('[decline-evidence-request] update:', updateError.message)
        return jsonResponse({ error: 'Mise à jour impossible' }, 500)
      }
      if (!saved || saved.length === 0) return jsonResponse({ error: REQUEST_CHANGED }, 409)
      await notifyMany(admin, [mission.lead_auditor_id, mission.associate_id], {
        type: 'client_response', title: `Document déclaré indisponible : ${request.evidence_catalog?.name ?? ''}`,
        body: 'Le client attend votre décision.',
        link: `/missions/${mission.id}?tab=scoping&sub=documents`,
        metadata: { mission_id: mission.id },
      })
      return jsonResponse({ success: true, status: 'declined_by_client' })
    }

    // action === 'cancel' : annuler une déclaration tant que l'auditeur n'a pas tranché
    if (request.status !== 'declined_by_client') {
      return jsonResponse({ error: REQUEST_CHANGED }, 409)
    }

    const status = request.auditor_decided_at ? 'reissued' : 'pending'
    // deno-lint-ignore no-explicit-any
    const { data: cancelled, error: cancelError } = await (admin.from('mission_evidence_requests') as any)
      .update({
        status,
        decline_reason: null,
        decline_justification: null,
        declined_by: null,
        declined_at: null,
      })
      .eq('id', request.id)
      .eq('status', 'declined_by_client')
      .select('id')
    if (cancelError) {
      console.error('[decline-evidence-request] cancel:', cancelError.message)
      return jsonResponse({ error: 'Annulation impossible' }, 500)
    }
    if (!cancelled || cancelled.length === 0) return jsonResponse({ error: REQUEST_CHANGED }, 409)
    // Un document a pu arriver au dossier pendant la déclaration.
    const { error: refreshError } = await admin.rpc('refresh_evidence_requests', { p_mission: request.mission_id })
    if (refreshError) console.error('[decline-evidence-request] suivi:', refreshError.message)
    return jsonResponse({ success: true, status })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur interne'
    console.error('[decline-evidence-request] error:', message)
    return jsonResponse({ error: 'Erreur interne' }, 500)
  }
})

function jsonResponse(data: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}
