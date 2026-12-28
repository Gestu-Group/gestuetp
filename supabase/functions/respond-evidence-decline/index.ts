import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { logActivity } from '../_shared/audit-log.ts'
import { DEFAULT_DOCUMENT_DAYS, dueIn, informClientOfExchange } from '../_shared/client-exchanges.ts'
import { CHANGED_MEANWHILE, CHECK_FAILED, isEditable, MISSION_CLOSED, noNewControl } from '../_shared/mission-steps.ts'
import { isInMissionTeam, NOT_IN_TEAM } from '../_shared/mission-team.ts'
import { mfaRefusal } from '../_shared/mfa.ts'

/**
 * Edge Function : respond-evidence-decline
 *
 * Permet à l'auditeur (membre du cabinet de la mission) de trancher sur une
 * déclaration cliente. Trois actions possibles :
 *
 *  - 'accept'  → status='accepted'  (la déclaration est entérinée, sort du périmètre)
 *  - 'reissue' → status='reissued'  (l'équipe insiste après une déclaration, ou demande une autre version
 *                                    d'un document reçu ; le client est prévenu, avec le motif)
 *  - 'escalate' → status='escalated_to_finding'
 *                + crée un control_assessment en draft sur le contrôle lié,
 *                  pré-rempli à partir du motif et de la justification client.
 *
 * Sécurité :
 *  - caller actif, membre du cabinet de la mission
 *  - demande en statut 'declined_by_client', ou 'uploaded' pour 'reissue' (sinon 409)
 *  - response_text obligatoire pour 'reissue'
 */

interface Payload {
  evidence_request_id: string
  action: 'accept' | 'reissue' | 'escalate'
  response_text?: string
  /** Pour escalate : permet d'override la classification suggérée. */
  finding_classification?: 'major_nc' | 'minor_nc' | 'observation'
}

const VALID_ACTIONS = new Set(['accept', 'reissue', 'escalate'])
const MAX_TEXT = 2000
const REQUEST_CHANGED = 'Cette demande vient de changer. Rechargez la page.'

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
      .select('id, organization_id, is_active')
      .eq('auth_id', caller.id)
      .single()

    if (!callerProfile) return jsonResponse({ error: 'Profil introuvable' }, 403)
    const cp = callerProfile as { id: string; organization_id: string; is_active: boolean }
    if (!cp.is_active) return jsonResponse({ error: 'Compte désactivé' }, 403)

    const body = await req.json() as Payload
    const { evidence_request_id, action } = body
    const responseText = typeof body.response_text === 'string' ? body.response_text.trim() : ''
    if (responseText.length > MAX_TEXT) return jsonResponse({ error: `Votre message dépasse ${MAX_TEXT} caractères.` }, 400)

    if (!evidence_request_id || !action) {
      return jsonResponse({ error: 'evidence_request_id et action requis' }, 400)
    }
    if (!VALID_ACTIONS.has(action)) {
      return jsonResponse({ error: 'action doit être accept, reissue ou escalate' }, 400)
    }
    if (action === 'reissue' && responseText.length === 0) {
      return jsonResponse({ error: 'Un commentaire est requis pour réémettre la demande' }, 400)
    }

    // Charger la demande + contexte (mission, evidence catalog → control)
    // deno-lint-ignore no-explicit-any
    const { data: requestData } = await (admin
      .from('mission_evidence_requests') as any)
      .select(`
        id, mission_id, status, due_date, decline_reason, decline_justification,
        evidence_catalog:evidence_catalog!inner(id, name, control_id),
        mission:missions!inner(id, name, client_id, cabinet_id, lead_auditor_id, associate_id, status)
      `)
      .eq('id', evidence_request_id)
      .single()
    if (!requestData) return jsonResponse({ error: 'Demande introuvable' }, 404)
    const request = requestData as {
      id: string
      mission_id: string
      status: string
      due_date: string | null
      decline_reason: string | null
      decline_justification: string | null
      evidence_catalog: { id: string; name: string; control_id: string }
      mission: { id: string; name: string; client_id: string | null; cabinet_id: string; lead_auditor_id: string | null; associate_id: string | null; status: string }
    }

    // Membership cabinet
    if (request.mission.cabinet_id !== cp.organization_id) {
      return jsonResponse({ error: 'Cette mission n\'appartient pas à votre cabinet' }, 403)
    }
    if (!(await isInMissionTeam(admin, cp.id, request.mission))) return jsonResponse({ error: NOT_IN_TEAM }, 403)

    // Statut de départ
    if (request.status !== 'declined_by_client' && !(action === 'reissue' && request.status === 'uploaded')) {
      return jsonResponse({ error: REQUEST_CHANGED }, 409)
    }

    if (request.mission.status === 'closure') return jsonResponse({ error: MISSION_CLOSED }, 409)

    const nowIso = new Date().toISOString()

    if (action === 'accept' || action === 'reissue') {
      const status = action === 'accept' ? 'accepted' : 'reissued'
      const newDue = dueIn(DEFAULT_DOCUMENT_DAYS)
      // Le statut lu est vérifié à l'écriture : un nouveau dépôt ou une autre décision a pu arriver entre-temps.
      // Les motifs du client (decline_*) sont gardés pour l'historique.
      // deno-lint-ignore no-explicit-any
      const { data: saved, error: e } = await (admin.from('mission_evidence_requests') as any)
        .update({
          status,
          auditor_response: responseText || null,
          auditor_decided_by: cp.id,
          auditor_decided_at: nowIso,
          ...(action === 'reissue' && (request.due_date ?? '') < newDue ? { due_date: newDue } : {}),
        })
        .eq('id', request.id)
        .eq('status', request.status)
        .select('id')
      if (e) { console.error('[respond-evidence-decline]', action, e.message); return jsonResponse({ error: 'Mise à jour impossible' }, 500) }
      if (!saved || saved.length === 0) return jsonResponse({ error: REQUEST_CHANGED }, 409)
      await logActivity(admin, {
        organizationId: request.mission.cabinet_id, actorUserId: cp.id,
        action: action === 'accept' ? 'document_request.decline_accepted' : 'document_request.reissued',
        targetType: 'document_request', targetId: request.id, targetLabel: request.evidence_catalog.name,
        summary: action === 'accept' ? 'Absence de document acceptée' : 'Document demandé de nouveau au client',
      })
      if (action === 'reissue') {
        await informClientOfExchange(admin, request.mission, { kind: 'reissued', name: request.evidence_catalog.name, comment: responseText })
      }
      return jsonResponse({ success: true, status })
    }

    // action === 'escalate' : créer un control_assessment NC pré-rempli
    const reason = request.decline_reason ?? 'inexistant'
    const suggestedClassif = body.finding_classification
      ?? (reason === 'inexistant' ? 'major_nc' : reason === 'confidentialite' ? 'minor_nc' : 'minor_nc')
    const conformityLevel = suggestedClassif === 'observation' ? 'pc' : 'nc'

    // Vérifier qu'un assessment n'existe pas déjà pour ce contrôle/mission
    // deno-lint-ignore no-explicit-any
    const { data: existing, error: existingError } = await (admin.from('control_assessments') as any)
      .select('id, status')
      .eq('mission_id', request.mission_id)
      .eq('control_id', request.evidence_catalog.control_id)
      .limit(1)
      .maybeSingle()
    if (existingError) {
      console.error('[respond-evidence-decline] existing:', existingError.message)
      return jsonResponse({ error: CHECK_FAILED }, 500)
    }
    if (!existing && ['internal_review', 'client_review'].includes(request.mission.status)) {
      return jsonResponse({ error: noNewControl(request.mission.status) }, 409)
    }

    let assessmentId: string
    const findingDescription = buildFindings(request.evidence_catalog.name, reason, request.decline_justification)
    const recommendation = buildRecommendation(request.evidence_catalog.name, reason)
    const risk = buildRisk(request.evidence_catalog.name, reason, suggestedClassif)
    const priority = suggestedClassif === 'major_nc' ? 'critical' : suggestedClassif === 'minor_nc' ? 'high' : 'medium'

    if (existing) {
      const e = existing as { id: string; status: string }
      if (!isEditable(e.status)) {
        return jsonResponse({
          error: 'L\'évaluation de ce contrôle est déjà soumise ou validée. Faites-la rejeter avant d\'y ajouter un constat.',
        }, 409)
      }
      // deno-lint-ignore no-explicit-any
      const { data: updated, error: updateErr } = await (admin.from('control_assessments') as any)
        .update({ conformity_level: conformityLevel })
        .eq('id', e.id)
        .eq('status', e.status)
        .select('id')
      if (updateErr) {
        console.error('[respond-evidence-decline] update assessment:', updateErr.message)
        return jsonResponse({ error: 'Mise à jour impossible' }, 500)
      }
      if (!updated || updated.length === 0) return jsonResponse({ error: CHANGED_MEANWHILE }, 409)
      assessmentId = e.id
    } else {
      // deno-lint-ignore no-explicit-any
      const { data: newAssess, error: insertErr } = await (admin.from('control_assessments') as any)
        .insert({
          mission_id: request.mission_id,
          control_id: request.evidence_catalog.control_id,
          auditor_id: cp.id,
          status: 'draft',
          conformity_level: conformityLevel,
        })
        .select('id')
        .single()
      if (insertErr || !newAssess) {
        console.error('[respond-evidence-decline] create assessment:', insertErr?.message)
        return jsonResponse({ error: 'Création de l\'assessment impossible' }, 500)
      }
      assessmentId = (newAssess as { id: string }).id
    }

    // Inserer la finding correspondante dans assessment_findings (modele findings-centric)
    // deno-lint-ignore no-explicit-any
    const { data: existingFindings } = await (admin.from('assessment_findings') as any)
      .select('id, ord')
      .eq('assessment_id', assessmentId)
    const nextOrd = ((existingFindings as Array<{ ord: number }> | null) ?? []).reduce((max, f) => Math.max(max, f.ord), -1) + 1
    // deno-lint-ignore no-explicit-any
    const { error: findingErr } = await (admin.from('assessment_findings') as any)
      .insert({
        assessment_id: assessmentId,
        ord: nextOrd,
        classification: suggestedClassif,
        description: findingDescription,
        risk,
        recommendation,
        priority,
        ai_generated: false,
      })
    if (findingErr) {
      console.error('[respond-evidence-decline] insert finding:', findingErr.message)
      return jsonResponse({ error: 'Création du constat impossible, réessayez.' }, 500)
    }

    // Marquer la demande
    // deno-lint-ignore no-explicit-any
    const { error: updErr } = await (admin.from('mission_evidence_requests') as any)
      .update({
        status: 'escalated_to_finding',
        auditor_response: responseText || null,
        auditor_decided_by: cp.id,
        auditor_decided_at: nowIso,
        escalated_assessment_id: assessmentId,
      })
      .eq('id', request.id)
    if (updErr) { console.error('[respond-evidence-decline] mark escalated:', updErr.message); return jsonResponse({ error: 'Mise à jour impossible' }, 500) }

    return jsonResponse({ success: true, status: 'escalated_to_finding', assessment_id: assessmentId })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur interne'
    console.error('[respond-evidence-decline] error:', message)
    return jsonResponse({ error: 'Erreur interne' }, 500)
  }
})

function buildFindings(docName: string, reason: string, justif: string | null): string {
  const reasonLabel = reason === 'inexistant'
    ? 'que ce document est inexistant dans son organisation'
    : reason === 'non_applicable'
      ? 'que ce contrôle ne s\'applique pas à son contexte'
      : 'que ce document existe mais est soumis à confidentialité'
  const today = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
  let text = `L'organisation n'a pas fourni le document attendu « ${docName} ». Le client a déclaré le ${today} ${reasonLabel}.`
  if (justif && justif.trim().length > 0) {
    text += `\n\nJustification du client : ${justif.trim()}`
  }
  text += `\n\nCette absence ne permet pas de démontrer la conformité aux exigences correspondantes.`
  return text
}

function buildRecommendation(docName: string, reason: string): string {
  if (reason === 'inexistant') {
    return `Élaborer et formaliser le document « ${docName} » couvrant les exigences attendues. Le faire valider par la direction et le tester avant la prochaine revue.`
  }
  if (reason === 'non_applicable') {
    return `Documenter formellement les motifs d'exclusion du contrôle dans la déclaration d'applicabilité (SoA), avec validation par la direction.`
  }
  return `Mettre à disposition une preuve alternative (entretien dirigé, walk-through, attestation managériale) permettant de couvrir l'objectif du contrôle sans exposer le document confidentiel.`
}

function buildRisk(docName: string, reason: string, classif: string): string {
  // Le texte de risque est calibré sur le motif de déclaration et la
  // classification décidée par l'auditeur (major_nc, minor_nc, observation).
  // Il vise à expliciter l'exposition concrète de l'organisation.
  const severityIntro = classif === 'major_nc'
    ? 'Risque élevé'
    : classif === 'minor_nc'
      ? 'Risque modéré'
      : 'Risque résiduel'

  if (reason === 'inexistant') {
    return `${severityIntro}. L'absence du document « ${docName} » prive l'organisation d'un cadre formel sur le sujet : les pratiques peuvent diverger d'une équipe à l'autre, les responsabilités ne sont pas tracées, et toute défaillance ne pourra être démontrée comme accidentelle plutôt que systémique. Exposition probable : non-conformité au référentiel, perte de mémoire organisationnelle en cas de turnover, difficulté à répondre à un audit externe ou à un contrôle réglementaire.`
  }
  if (reason === 'non_applicable') {
    return `${severityIntro}. Le client estime que ce contrôle ne s'applique pas à son contexte. Si cette exclusion n'est pas correctement documentée et justifiée dans la déclaration d'applicabilité (SoA), l'organisation s'expose à une non-conformité formelle au référentiel et à une remise en cause de la portée de la certification visée.`
  }
  // confidentialite
  return `${severityIntro}. Le document existe mais n'est pas communicable. L'auditeur ne peut donc pas vérifier directement son contenu, ce qui crée une zone d'ombre dans la couverture du contrôle. À défaut de preuve alternative (entretien dirigé, attestation managériale, walk-through), la conformité ne peut être affirmée et l'organisation s'expose à une réserve dans le rapport d'audit.`
}

function jsonResponse(data: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}
