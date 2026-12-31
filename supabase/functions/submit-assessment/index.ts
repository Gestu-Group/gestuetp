import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { clearWaits, missingEvidence, NOTHING_FOUND, readCorrection, readGapReason, readNaReason, saveGap, TEXT_TOO_LONG, type GapReason } from '../_shared/assessment-submission.ts'
import { CHANGED_MEANWHILE, CHECK_FAILED, MISSION_CLOSED, SCOPING_OPEN, isScoping, refuse, submittedStatus } from '../_shared/mission-steps.ts'
import { mfaRefusal } from '../_shared/mfa.ts'
import { isInMissionTeam, NOT_IN_TEAM } from '../_shared/mission-team.ts'
import { notify } from '../_shared/notify.ts'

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

    // 1. Verifier l'appelant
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
      .select('id, is_active')
      .eq('auth_id', caller.id)
      .single()

    if (!callerProfile || !callerProfile.is_active) {
      return new Response(
        JSON.stringify({ error: 'Profil introuvable' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 2. Parser le payload
    const { assessment_id, conformity_override_reason, missing_evidence, correction_note } = await req.json()
    if (!assessment_id) {
      return new Response(
        JSON.stringify({ error: 'assessment_id requis' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 3. Charger l'assessment (incl. conformity_level pour validation coherence)
    const { data: assessment, error: aErr } = await supabaseAdmin
      .from('control_assessments')
      .select('id, auditor_id, mission_id, status, conformity_level, na_reason, na_details')
      .eq('id', assessment_id)
      .single()

    if (aErr || !assessment) {
      return new Response(
        JSON.stringify({ error: 'Assessment introuvable' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 4. Verifier que l'appelant est l'auditeur
    if (assessment.auditor_id !== callerProfile.id) {
      return new Response(
        JSON.stringify({ error: 'Seul l\'auditeur affecté peut soumettre' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 5. Verifier que le statut permet la soumission
    if (assessment.status !== 'draft' && assessment.status !== 'rejected') {
      return new Response(
        JSON.stringify({ error: 'Ce contrôle a déjà été soumis' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 6. Verifier qu'au moins un constat (assessment_findings) est defini
    //    + completude des NC majeures/mineures (recommandation + priorite obligatoires)
    //    + coherence findings <-> conformity_level (warning : justification requise si ecart)
    const { data: findings, error: findingsError } = await supabaseAdmin
      .from('assessment_findings')
      .select('id, classification, recommendation, priority')
      .eq('assessment_id', assessment_id)
    if (findingsError) {
      console.error('submit-assessment findings:', findingsError.message)
      return refuse(CHECK_FAILED, 500)
    }

    const findingsList = (findings ?? []) as Array<{
      id: string
      classification: 'major_nc' | 'minor_nc' | 'observation' | 'strength'
      recommendation: string | null
      priority: 'critical' | 'high' | 'medium' | 'low' | null
    }>

    // « Rien à signaler » (conforme) et « non applicable » se soumettent sans constat, tout autre niveau en demande un.
    const level = assessment.conformity_level as 'c' | 'lc' | 'pc' | 'nc' | 'na' | null
    if (!level || (findingsList.length === 0 && level !== 'na' && level !== 'c')) return refuse(NOTHING_FOUND, 400)
    const na = level === 'na' ? readNaReason(assessment.na_reason, assessment.na_details) : null
    if (typeof na === 'string') return refuse(na, 400)
    const correction = assessment.status === 'rejected' ? readCorrection(correction_note) : null
    if (correction && typeof correction === 'object') return refuse(TEXT_TOO_LONG, 400)

    // Variante B : blocage dur sur recommandation/priorite manquantes pour les NC.
    const incomplete = findingsList.filter((f) => {
      const isNc = f.classification === 'major_nc' || f.classification === 'minor_nc'
      if (!isNc) return false
      const missingReco = !f.recommendation || f.recommendation.trim().length === 0
      const missingPrio = !f.priority
      return missingReco || missingPrio
    })
    if (incomplete.length > 0) {
      return new Response(
        JSON.stringify({
          error: `${incomplete.length === 1 ? 'Une non-conformité n’a' : `${incomplete.length} non-conformités n’ont`} pas de recommandation ou de priorité. Complétez avant de soumettre.`,
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Coherence findings <-> conformity_level (matrice metier).
    const counts = findingsList.reduce(
      (acc, f) => {
        if (f.classification === 'major_nc') acc.major++
        else if (f.classification === 'minor_nc') acc.minor++
        else if (f.classification === 'observation') acc.observation++
        else if (f.classification === 'strength') acc.strength++
        return acc
      },
      { major: 0, minor: 0, observation: 0, strength: 0 },
    )
    let coherent: boolean
    if (counts.major > 0) coherent = level === 'nc' || level === 'pc'
    else if (counts.minor > 0) coherent = level === 'pc' || level === 'lc'
    else if (counts.observation > 0 || counts.strength > 0) coherent = level === 'c' || level === 'lc'
    else coherent = true
    // Justification d'ecart desormais FACULTATIVE : on ne bloque plus la soumission si le
    // niveau choisi diverge des findings. Si une justification est fournie, on la persiste
    // (visible en revue + audit trail) ; sinon on laisse null. Le blocage dur sur les NC
    // incompletes (recommandation/priorite manquantes) reste en vigueur ci-dessus.
    const reason = typeof conformity_override_reason === 'string' ? conformity_override_reason.trim() : ''
    const persistedReason = (!coherent && reason.length > 0) ? reason : null

    // 7. Check if submitter is the lead auditor → skip lead_review
    const { data: mission, error: missionError } = await supabaseAdmin
      .from('missions')
      .select('id, lead_auditor_id, associate_id, status')
      .eq('id', assessment.mission_id)
      .single()
    if (missionError || !mission) {
      console.error('submit-assessment mission:', missionError?.message)
      return refuse(CHECK_FAILED, 500)
    }
    if (!(await isInMissionTeam(supabaseAdmin, callerProfile.id, mission))) return refuse(NOT_IN_TEAM, 403)
    if (mission.status === 'closure') return refuse(MISSION_CLOSED, 409)
    if (isScoping(mission.status)) return refuse(SCOPING_OPEN, 409)

    // 7 bis. Une preuve attendue manque : la soumission reste possible, avec une explication lue par le relecteur.
    let missingNames: string[] = []
    let gap: GapReason | null = null
    if (level !== 'na') {
      const missing = await missingEvidence(supabaseAdmin, [assessment_id])
      if (!missing) return refuse(CHECK_FAILED, 500)
      missingNames = missing.get(assessment_id) ?? []
      if (missingNames.length > 0) {
        const read = readGapReason(missing_evidence)
        if (typeof read === 'string') return refuse(read, 400)
        gap = read
      }
    }

    const isLead = mission.lead_auditor_id === callerProfile.id
    const hasAssociate = !!mission.associate_id

    // If lead submits his own work:
    //   - skip lead_review (can't review yourself)
    //   - go directly to in_review (associate review)
    //   - if no associate exists, this is a problem (minimum 2 people required)
    const newStatus = submittedStatus(isLead, hasAssociate)
    if (isLead && !hasAssociate) {
      console.warn('[submit-assessment] Chef de mission sans associé : personne ne peut relire ce contrôle.')
    }

    // 8. Mettre a jour le statut + persister la justification d'ecart si presente
    const { data: updated, error: updateError } = await supabaseAdmin
      .from('control_assessments')
      .update({ status: newStatus, conformity_override_reason: persistedReason, na_reason: na?.na_reason ?? null, na_details: na?.na_details ?? null })
      .eq('id', assessment_id)
      .eq('status', assessment.status)
      // La conclusion vérifiée ci-dessus, pas une autre écrite entre-temps.
      .eq('conformity_level', level)
      .select('id')

    if (updateError) {
      console.error('submit-assessment update:', updateError.message)
      return new Response(
        JSON.stringify({ error: 'Erreur lors de la soumission' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!updated || updated.length === 0) return refuse(CHANGED_MEANWHILE, 409)

    // 9. Creer une entree dans assessment_validations ; la relecture du chef est automatique sur son propre travail
    const trace = [{
      assessment_id, stage: 'auditor_submitted', decision: 'approved',
      comment: correction ?? (isLead ? 'Soumis par le chef de mission (revue lead saut\u00e9e)' : null),
      validated_by: callerProfile.id,
    }]
    if (isLead && hasAssociate) {
      trace.push({
        assessment_id, stage: 'lead_review', decision: 'approved',
        comment: 'Validation automatique : constat soumis par le chef de mission lui-m\u00eame',
        validated_by: callerProfile.id,
      })
    }
    const gapSaved = await saveGap(supabaseAdmin, assessment_id, callerProfile.id, missingNames, gap)
    const { error: valError } = gapSaved ? await supabaseAdmin.from('assessment_validations').insert(trace) : { error: { message: 'explication non enregistrée' } }
    if (valError) {
      console.error('submit-assessment validation:', valError.message)
      const { error: undoError } = await supabaseAdmin
        .from('control_assessments')
        .update({ status: assessment.status, na_reason: assessment.na_reason, na_details: assessment.na_details })
        .eq('id', assessment_id)
        .eq('status', newStatus)
      if (undoError) console.error('submit-assessment undo:', undoError.message)
      return refuse('Erreur lors de la soumission', 500)
    }

    await clearWaits(supabaseAdmin, [assessment_id])

    // 9. Mettre a jour le statut de la mission vers fieldwork si necessaire
    await supabaseAdmin
      .from('missions')
      .update({ status: 'fieldwork' })
      .eq('id', assessment.mission_id)
      .in('status', ['planning'])

    // 10. Auto-transition: si TOUS les assessments sont soumis → passer en internal_review
    const { data: allAssessments } = await supabaseAdmin
      .from('control_assessments')
      .select('status')
      .eq('mission_id', assessment.mission_id)

    if (allAssessments && allAssessments.length > 0) {
      const allSubmitted = allAssessments.every(
        (a: { status: string }) => a.status === 'submitted' || a.status === 'in_review' || a.status === 'approved'
      )
      if (allSubmitted) {
        await supabaseAdmin
          .from('missions')
          .update({ status: 'internal_review' })
          .eq('id', assessment.mission_id)
          .eq('status', 'fieldwork')
      }
    }

    // 11. Notifier le prochain relecteur (in-app, fail-soft)
    const reviewerId = isLead && hasAssociate ? mission.associate_id : mission.lead_auditor_id
    if (reviewerId && reviewerId !== callerProfile.id) {
      await notify(supabaseAdmin, {
        userId: reviewerId, type: 'submission',
        title: 'Évaluation à relire',
        body: 'Une évaluation a été soumise et attend votre relecture.',
        link: `/missions/${assessment.mission_id}`,
        metadata: { mission_id: assessment.mission_id, assessment_id },
      })
    }

    return new Response(
      JSON.stringify({ success: true, auto_review: allAssessments?.every((a: { status: string }) => a.status !== 'draft' && a.status !== 'rejected') ?? false }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    console.error('submit-assessment unexpected:', err)
    return new Response(
      JSON.stringify({ error: 'Erreur interne' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
