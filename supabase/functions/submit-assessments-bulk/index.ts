import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { clearWaits, GAP_REASON_REQUIRED, missingEvidence, readGapReason, readNaReason, saveGap, type GapReason, type NaReason } from '../_shared/assessment-submission.ts'
import { CHECK_FAILED, isScoping, submittedStatus } from '../_shared/mission-steps.ts'
import { isInMissionTeam } from '../_shared/mission-team.ts'
import { mfaRefusal } from '../_shared/mfa.ts'
import { notify } from '../_shared/notify.ts'

// Soumission en lot : contrôles vérifiés un par un, sans rien à signaler, ou non applicables pour le même motif.
// Mêmes règles que submit-assessment. Un contrôle déjà porteur de constats, ou à examiner en premier, est écarté
// avec un motif : il se soumet séparément. La mission avance une seule fois, à la fin.

/** Limite d'une réponse de la base. */
const MAX_ROWS = 1000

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
    const { assessment_ids, conformity_level = 'c', na_reason, na_details, missing_evidence } = await req.json()
    if (!Array.isArray(assessment_ids) || assessment_ids.length === 0) {
      return json({ error: 'assessment_ids requis' }, 400)
    }
    if (assessment_ids.length > 200) {
      return json({ error: 'Trop de contrôles sélectionnés (max 200)' }, 400)
    }
    if (conformity_level !== 'c' && conformity_level !== 'na') return json({ error: 'Conclusion invalide' }, 400)
    const isNa = conformity_level === 'na'
    const read = isNa ? readNaReason(na_reason, na_details) : null
    if (typeof read === 'string') return json({ error: read }, 400)
    const na: NaReason | { na_reason: null; na_details: null } = read ?? { na_reason: null, na_details: null }
    // Une explication par contrôle, sous son identifiant. Corps de requête non typé : relu par readGapReason.
    const gapInputs = (typeof missing_evidence === 'object' && missing_evidence !== null ? missing_evidence : {}) as Record<string, unknown>
    const ids: string[] = [...new Set(assessment_ids.map((x: unknown) => String(x)))]

    // 3. Charger les assessments + comptes de constats + missions (pour le saut lead)
    const { data: assessments, error: assessmentsError } = await admin
      .from('control_assessments')
      .select('id, auditor_id, mission_id, status, control_id, conformity_level, conformity_override_reason, na_reason, na_details')
      .in('id', ids)
    const byId = new Map((assessments ?? []).map((a) => [a.id as string, a]))

    // Une réponse pleine peut être incomplète : le lot est alors refusé plus bas.
    const { data: findingRows, error: findingsError } = await admin
      .from('assessment_findings')
      .select('assessment_id')
      .in('assessment_id', ids)
      .limit(MAX_ROWS)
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
    const { data: priorityRows, error: priorityError } = await admin
      .from('mission_risk_controls').select('control_id, risk:mission_risks!inner(mission_id)').in('risk.mission_id', missionIds)
      .in('control_id', [...new Set((assessments ?? []).map((a) => a.control_id as string))]).limit(MAX_ROWS)
    // Sans ces lectures, un contrôle porteur d'écarts pourrait partir « conforme ».
    const readError = assessmentsError ?? findingsError ?? missionsError ?? priorityError
    if (readError) {
      console.error('submit-assessments-bulk read:', readError.message)
      return json({ error: CHECK_FAILED }, 500)
    }
    if ((findingRows ?? []).length >= MAX_ROWS || (priorityRows ?? []).length >= MAX_ROWS) return json({ error: 'Trop de contrôles à vérifier en une fois. Sélectionnez-en moins.' }, 400)
    // Relation imbriquée non typée : forme fixée par le select ci-dessus.
    const priority = new Set(((priorityRows ?? []) as unknown as { control_id: string; risk: { mission_id: string } }[]).map((r) => `${r.risk.mission_id}/${r.control_id}`))
    const missing = isNa ? new Map<string, string[]>() : await missingEvidence(admin, ids)
    if (!missing) return json({ error: CHECK_FAILED }, 500)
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

      if (priority.has(`${a.mission_id}/${a.control_id}`)) { results.push({ assessment_id: id, ok: false, reason: 'à examiner en premier : soumettez-le séparément' }); continue }
      const names = missing.get(id) ?? []
      let gap: GapReason | null = null
      if (names.length > 0) {
        const given = readGapReason(gapInputs[id])
        if (typeof given === 'string') { results.push({ assessment_id: id, ok: false, reason: given === GAP_REASON_REQUIRED ? 'une preuve attendue manque : dites pourquoi vous soumettez sans elle' : 'explication trop longue' }); continue }
        gap = given
      }

      // Saut de revue lead (identique à submit-assessment).
      const isLead = mission.lead_auditor_id === callerProfile.id
      const hasAssociate = !!mission.associate_id
      const newStatus = submittedStatus(isLead, hasAssociate)

      const { data: updated, error: uErr } = await admin
        .from('control_assessments')
        .update({ status: newStatus, conformity_level, conformity_override_reason: null, ...na })
        .eq('id', id)
        .eq('status', a.status)
        .select('id')
      if (uErr || !updated || updated.length === 0) {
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
      const gapSaved = await saveGap(admin, id, callerProfile.id, names, gap)
      const { error: vErr } = gapSaved ? await admin.from('assessment_validations').insert(trace) : { error: { message: 'explication non enregistrée' } }
      if (vErr) {
        console.error('submit-assessments-bulk validation:', vErr.message)
        const { error: undoError } = await admin
          .from('control_assessments')
          .update({ status: a.status, conformity_level: a.conformity_level, conformity_override_reason: a.conformity_override_reason, na_reason: a.na_reason, na_details: a.na_details })
          .eq('id', id)
          .eq('status', newStatus)
        if (undoError) console.error('submit-assessments-bulk undo:', undoError.message)
        results.push({ assessment_id: id, ok: false, reason: 'erreur soumission' }); continue
      }

      submitted++
      affectedMissions.add(a.mission_id as string)
      results.push({ assessment_id: id, ok: true })
    }

    await clearWaits(admin, results.filter((r) => r.ok).map((r) => r.assessment_id))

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
