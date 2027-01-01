import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, isEditable, MISSION_CLOSED, noNewControl } from '../_shared/mission-steps.ts'
import { authenticateCaller, sameCabinet, ACCESS_DENIED } from '../_shared/auth.ts'
import { hasCabinetPerm } from '../_shared/cabinet-permissions.ts'

interface AssignmentEntry {
  control_id: string
  auditor_id: string
}

function jsonError(message: string, status: number): Response {
  return new Response(
    JSON.stringify({ error: message }),
    { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  )
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // 1. Authentifier l'appelant (+ is_active)
    const auth = await authenticateCaller(supabaseAdmin, req)
    if (!auth.ok) return jsonError(auth.message, auth.status)
    const callerProfile = auth.profile

    // 2. Parser le payload
    const { mission_id, assignments } = await req.json() as {
      mission_id: string
      assignments: AssignmentEntry[]
    }

    if (!mission_id || !assignments || assignments.length === 0) {
      return jsonError('mission_id et assignments requis', 400)
    }

    // 3. Verifier que la mission existe
    const { data: mission, error: mErr } = await supabaseAdmin
      .from('missions')
      .select('id, cabinet_id, framework_id, lead_auditor_id, associate_id, status')
      .eq('id', mission_id)
      .single()

    if (mErr || !mission) return jsonError('Mission introuvable', 404)

    // 4. Cloisonnement cabinet + permission requise
    if (!sameCabinet(callerProfile, mission.cabinet_id)) {
      return jsonError(ACCESS_DENIED, 403)
    }
    if (!(await hasCabinetPerm(supabaseAdmin, callerProfile.id, 'can_assign_team'))) {
      return jsonError('Permission can_assign_team requise', 403)
    }
    // Même règle que manage-team : la répartition revient aux responsables de CETTE mission.
    if (![mission.lead_auditor_id, mission.associate_id].includes(callerProfile.id)) {
      return jsonError('Seuls le chef de mission et l\'associé peuvent affecter les contrôles.', 403)
    }

    // 4b. Valider que chaque auditeur appartient au cabinet de la mission
    const auditorIds = [...new Set(assignments.map((a) => a.auditor_id))]
    const { data: validAuditors } = await supabaseAdmin
      .from('users')
      .select('id, is_active')
      .in('id', auditorIds)
      .eq('organization_id', mission.cabinet_id)
    if ((validAuditors ?? []).length !== auditorIds.length) {
      return jsonError('Un auditeur ne fait pas partie du cabinet', 403)
    }
    if ((validAuditors ?? []).some((u: { is_active: boolean }) => !u.is_active)) {
      return jsonError('Un auditeur n\'a plus de compte actif. Affectez ses contrôles à une autre personne.', 409)
    }

    // L'auditeur doit faire partie de l'équipe : sinon il ne pourrait pas ouvrir la mission.
    const { data: team, error: teamError } = await supabaseAdmin
      .from('mission_members').select('user_id').eq('mission_id', mission_id).in('user_id', auditorIds)
    if (teamError) {
      console.error('assign-controls equipe:', teamError.message)
      return jsonError(CHECK_FAILED, 500)
    }
    if (new Set((team ?? []).map((m: { user_id: string }) => m.user_id)).size !== auditorIds.length) {
      return jsonError('Ajoutez d\'abord cette personne à l\'équipe de la mission.', 409)
    }

    // 4b-bis. L'associé est le validateur ultime : il ne peut PAS se voir affecter
    //          de contrôle, sinon il validerait sa propre évaluation (SoD, constat M2).
    if (mission.associate_id && auditorIds.includes(mission.associate_id)) {
      return jsonError('L\'associé (validateur ultime) ne peut pas être affecté à des contrôles', 400)
    }

    // 4c. Valider que chaque contrôle appartient au référentiel de la mission
    const controlIds = [...new Set(assignments.map((a) => a.control_id))]
    const { data: ctrlRows } = await supabaseAdmin
      .from('controls')
      .select('id, domain_id')
      .in('id', controlIds)
    if ((ctrlRows ?? []).length !== controlIds.length) {
      return jsonError('Contrôle inconnu', 400)
    }
    const domainIds = [...new Set((ctrlRows as Array<{ domain_id: string }>).map((c) => c.domain_id))]
    const { data: domRows } = await supabaseAdmin
      .from('domains')
      .select('id, framework_id')
      .in('id', domainIds)
    if (!(domRows as Array<{ framework_id: string }> ?? []).every((d) => d.framework_id === mission.framework_id)) {
      return jsonError('Un contrôle n\'appartient pas au référentiel de la mission', 400)
    }

    // 4d. Un contrôle exclu au cadrage ne s'affecte pas
    const { data: excluded, error: excludedError } = await supabaseAdmin
      .from('mission_exclusions').select('control_id').eq('mission_id', mission_id).in('control_id', controlIds).limit(1)
    if (excludedError) {
      console.error('assign-controls exclusions:', excludedError.message)
      return jsonError(CHECK_FAILED, 500)
    }
    if ((excluded ?? []).length > 0) {
      return jsonError('Un contrôle a été exclu au cadrage. Rechargez la page.', 409)
    }

    // 5. Étape de la mission et contrôles déjà soumis : leur travail ne repart jamais de zéro
    if (mission.status === 'closure') return jsonError(MISSION_CLOSED, 409)
    const { data: existingRows, error: existingError } = await supabaseAdmin
      .from('control_assessments')
      .select('control_id, auditor_id, status')
      .eq('mission_id', mission_id)
      .in('control_id', controlIds)
    if (existingError) {
      console.error('assign-controls existing:', existingError.message)
      return jsonError(CHECK_FAILED, 500)
    }
    const existing = new Map((existingRows as Array<{ control_id: string; auditor_id: string; status: string }>).map((r) => [r.control_id, r]))
    if (['internal_review', 'client_review'].includes(mission.status) && controlIds.some((id) => !existing.has(id))) {
      return jsonError(noNewControl(mission.status), 409)
    }
    const isLocked = (a: AssignmentEntry): boolean => {
      const current = existing.get(a.control_id)
      return !!current && !isEditable(current.status)
    }
    const skipped = assignments.filter((a) => isLocked(a) && existing.get(a.control_id)?.auditor_id !== a.auditor_id).length
    const entries = assignments.filter((a) => !isLocked(a)).map((a) => ({
      mission_id,
      control_id: a.control_id,
      auditor_id: a.auditor_id,
    }))
    if (entries.length === 0 && skipped > 0) {
      return jsonError('Contrôle déjà soumis ou validé : son auditeur ne peut plus changer.', 409)
    }

    if (entries.length > 0) {
      // 6. Affectations, puis brouillons des nouveaux contrôles, sans toucher aux travaux existants
      const { error: insertError } = await supabaseAdmin
        .from('mission_control_assignments')
        .upsert(entries, { onConflict: 'mission_id,control_id' })
      if (insertError) {
        console.error('assign-controls insert:', insertError.message)
        return jsonError('Erreur lors de l\'affectation', 500)
      }
      const { error: assessError } = await supabaseAdmin
        .from('control_assessments')
        .upsert(entries.map((e) => ({ ...e, status: 'draft' })), { onConflict: 'mission_id,control_id', ignoreDuplicates: true })
      if (assessError) {
        console.error('assign-controls assessments:', assessError.message)
        return jsonError('Erreur lors de l\'affectation', 500)
      }
      const moved = entries.filter((e) => existing.has(e.control_id) && existing.get(e.control_id)?.auditor_id !== e.auditor_id)
      for (const auditorId of new Set(moved.map((e) => e.auditor_id))) {
        const { error: moveError } = await supabaseAdmin
          .from('control_assessments')
          .update({ auditor_id: auditorId })
          .eq('mission_id', mission_id)
          .in('control_id', moved.filter((e) => e.auditor_id === auditorId).map((e) => e.control_id))
          .in('status', ['draft', 'rejected'])
        if (moveError) {
          console.error('assign-controls move:', moveError.message)
          return jsonError('Erreur lors de l\'affectation', 500)
        }
      }
    }

    return new Response(
      JSON.stringify({ success: true, count: entries.length, skipped }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    console.error('assign-controls unexpected:', err)
    return new Response(
      JSON.stringify({ error: 'Erreur interne' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
