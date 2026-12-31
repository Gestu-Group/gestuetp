import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, isScoping, submittedStatus } from '../_shared/mission-steps.ts'
import { isInMissionTeam } from '../_shared/mission-team.ts'
import { mfaRefusal } from '../_shared/mfa.ts'
import { notify } from '../_shared/notify.ts'

// Soumission de masse « Marquer conforme & soumettre » (voie express Conforme, RFC UX Lot 3).
//
// Pour chaque assessment fourni, la fonction n'agit QUE si :
//   - l'appelant est l'auditeur affecté
//   - le statut est 'draft' ou 'rejected'
//   - il n'a AUCUN constat (assessment_findings)
// Alors : niveau de conformité = 'c', on joint une observation standard
// « Conforme, aucun écart identifié. », puis on soumet (mêmes règles que
// submit-assessment, y compris le saut de revue lead). Tout le reste est
// ignoré avec un motif - jamais de contrôle porteur de constats touché, donc
// aucune incohérence NC/matrice possible. La transition de mission est calculée
// une seule fois par mission concernée, à la fin.

interface BulkResult { assessment_id: string; ok: boolean; reason?: string }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const json = (body: unknown, status: number): Response =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Non autorisé' }, 401)

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    // 1. Appelant
    const token = authHeader.replace('Bearer ', '')
    const mfaDenied = mfaRefusal(token, corsHeaders)
    if (mfaDenied) return mfaDenied
    const { data: { user: caller }, error: authError } = await admin.auth.getUser(token)
    if (authError || !caller) return json({ error: 'Non autorisé' }, 401)

    const { data: callerProfile } = await admin
      .from('users')
      .select('id, is_active')
      .eq('auth_id', caller.id)
      .single()
    if (!callerProfile || !callerProfile.is_active) return json({ error: 'Profil introuvable' }, 403)

    // 2. Payload
    const { assessment_ids } = await req.json()
    if (!Array.isArray(assessment_ids) || assessment_ids.length === 0) {
      return json({ error: 'assessment_ids requis' }, 400)
    }
    if (assessment_ids.length > 200) {
      return json({ error: 'Trop de contrôles sélectionnés (max 200)' }, 400)
    }
    const ids: string[] = [...new Set(assessment_ids.map((x: unknown) => String(x)))]

    // 3. Charger les assessments + comptes de constats + missions (pour le saut lead)
    const { data: assessments, error: assessmentsError } = await admin
      .from('control_assessments')
      .select('id, auditor_id, mission_id, status, conformity_level, conformity_override_reason')
      .in('id', ids)
    const byId = new Map((assessments ?? []).map((a) => [a.id as string, a]))

    const { data: findingRows, error: findingsError } = await admin
      .from('assessment_findings')
      .select('assessment_id')
      .in('assessment_id', ids)
    const findingCount = new Map<string, number>()
    for (const f of findingRows ?? []) {
      const k = (f as { assessment_id: string }).assessment_id
      findingCount.set(k, (findingCount.get(k) ?? 0) + 1)
    }

    const missionIds = [...new Set((assessments ?? []).map((a) => a.mission_id as string))]
    const { data: missionRows, error: missionsError } = await admin
      .from('missions')
      .select('id, lead_auditor_id, associate_id, status')
      .in('id', missionIds)
    // Sans ces lectures, un contrôle porteur d'écarts pourrait partir « conforme ».
    const readError = assessmentsError ?? findingsError ?? missionsError
    if (readError) {
      console.error('submit-assessments-bulk read:', readError.message)
      return json({ error: CHECK_FAILED }, 500)
    }
    const missionById = new Map((missionRows ?? []).map((m) => [m.id as string, m]))

    // Une personne retirée de l'équipe ne soumet plus ses anciens contrôles.
    const teamMissions = new Set<string>()
    for (const [missionId, m] of missionById) {
      if (await isInMissionTeam(admin, callerProfile.id, { id: missionId, lead_auditor_id: m.lead_auditor_id, associate_id: m.associate_id })) teamMissions.add(missionId)
    }

    const results: BulkResult[] = []
    const affectedMissions = new Set<string>()
    let submitted = 0

    for (const id of ids) {
      const a = byId.get(id)
      if (!a) { results.push({ assessment_id: id, ok: false, reason: 'introuvable' }); continue }
      if (a.auditor_id !== callerProfile.id) { results.push({ assessment_id: id, ok: false, reason: 'non affecté' }); continue }
      if (a.status !== 'draft' && a.status !== 'rejected') { results.push({ assessment_id: id, ok: false, reason: 'déjà soumis' }); continue }
      if ((findingCount.get(id) ?? 0) > 0) { results.push({ assessment_id: id, ok: false, reason: 'a déjà des constats' }); continue }

      const mission = missionById.get(a.mission_id)
      if (!mission) { results.push({ assessment_id: id, ok: false, reason: 'mission introuvable' }); continue }
      if (!teamMissions.has(a.mission_id)) { results.push({ assessment_id: id, ok: false, reason: 'vous ne faites plus partie de l’équipe' }); continue }
      if (mission.status === 'client_review') { results.push({ assessment_id: id, ok: false, reason: 'rouvert après une observation du client : soumettez-le séparément' }); continue }
      if (mission.status === 'closure') { results.push({ assessment_id: id, ok: false, reason: 'mission clôturée' }); continue }
      if (isScoping(mission.status)) { results.push({ assessment_id: id, ok: false, reason: 'le cadrage de la mission n’est pas terminé' }); continue }

      // Constat auto « Conforme » (cohérent avec le niveau 'c' dans la matrice métier).
      const { data: finding, error: fErr } = await admin.from('assessment_findings').insert({
        assessment_id: id,
        ord: 0,
        classification: 'observation',
        description: 'Conforme, aucun écart identifié.',
        ai_generated: false,
      }).select('id').single()
      if (fErr || !finding) { results.push({ assessment_id: id, ok: false, reason: 'erreur constat' }); continue }

      // Saut de revue lead (identique à submit-assessment).
      const isLead = mission.lead_auditor_id === callerProfile.id
      const hasAssociate = !!mission.associate_id
      const newStatus = submittedStatus(isLead, hasAssociate)

      const removeFinding = async (): Promise<void> => {
        const { error } = await admin.from('assessment_findings').delete().eq('id', finding.id)
        if (error) console.error('submit-assessments-bulk undo finding:', error.message)
      }

      const { data: updated, error: uErr } = await admin
        .from('control_assessments')
        .update({ status: newStatus, conformity_level: 'c', conformity_override_reason: null })
        .eq('id', id)
        .eq('status', a.status)
        .select('id')
      if (uErr || !updated || updated.length === 0) {
        await removeFinding()
        results.push({ assessment_id: id, ok: false, reason: 'erreur soumission' }); continue
      }

      const trace = [{
        assessment_id: id, stage: 'auditor_submitted', decision: 'approved',
        comment: isLead ? 'Soumis par le chef de mission (revue lead sautée)' : null,
        validated_by: callerProfile.id,
      }]
      if (isLead && hasAssociate) {
        trace.push({
          assessment_id: id, stage: 'lead_review', decision: 'approved',
          comment: 'Validation automatique : constat soumis par le chef de mission lui-même',
          validated_by: callerProfile.id,
        })
      }
      const { error: vErr } = await admin.from('assessment_validations').insert(trace)
      if (vErr) {
        console.error('submit-assessments-bulk validation:', vErr.message)
        const { error: undoError } = await admin
          .from('control_assessments')
          .update({ status: a.status, conformity_level: a.conformity_level, conformity_override_reason: a.conformity_override_reason })
          .eq('id', id)
          .eq('status', newStatus)
        if (undoError) console.error('submit-assessments-bulk undo:', undoError.message)
        await removeFinding()
        results.push({ assessment_id: id, ok: false, reason: 'erreur soumission' }); continue
      }

      submitted++
      affectedMissions.add(a.mission_id as string)
      results.push({ assessment_id: id, ok: true })
    }

    // 4. Transition de mission, une fois par mission concernée.
    for (const mid of affectedMissions) {
      await admin.from('missions')
        .update({ status: 'fieldwork' })
        .eq('id', mid)
        .in('status', ['planning'])

      const { data: all } = await admin
        .from('control_assessments')
        .select('status')
        .eq('mission_id', mid)
      if (all && all.length > 0) {
        const allSubmitted = all.every((x: { status: string }) =>
          x.status === 'submitted' || x.status === 'in_review' || x.status === 'approved')
        if (allSubmitted) {
          await admin.from('missions')
            .update({ status: 'internal_review' })
            .eq('id', mid)
            .eq('status', 'fieldwork')
        }
      }
    }

    // 5. Notifier les relecteurs des missions concernées (une notif/mission, fail-soft)
    for (const mid of affectedMissions) {
      const m = missionById.get(mid)
      const reviewerId = (m?.lead_auditor_id === callerProfile.id && m?.associate_id) ? m.associate_id : m?.lead_auditor_id
      if (reviewerId && reviewerId !== callerProfile.id) {
        await notify(admin, {
          userId: reviewerId, type: 'submission',
          title: 'Évaluations à relire',
          body: 'Des évaluations ont été soumises et attendent votre relecture.',
          link: `/missions/${mid}`,
          metadata: { mission_id: mid },
        })
      }
    }

    return json({ success: true, submitted_count: submitted, results }, 200)
  } catch (err) {
    console.error('submit-assessments-bulk unexpected:', err)
    return json({ error: 'Erreur interne' }, 500)
  }
})
