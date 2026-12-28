// Edge function: generate-action-plan
// Cree idempotemment une CAR par finding classifie (major_nc / minor_nc / observation).
// Source : assessment_findings (modele findings-centric, 1 CAR par finding au lieu de
// 1 par assessment). Idempotence : skip si une CAR existe deja pour ce finding_id.
// Garde : seul le chef de mission ou l'associe peut declencher.

import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { mfaRefusal } from '../_shared/mfa.ts'
import { DEFAULT_RESPONSE_DAYS, informClientOfActions } from '../_shared/client-actions.ts'
import { refuse } from '../_shared/mission-steps.ts'

interface AssessmentRow {
  id: string
  control_id: string
  controls: { code: string | null; name: string | null } | null
}

interface FindingRow {
  id: string
  assessment_id: string
  classification: string
  description: string
  proposed_deadline: string | null
  systemic_group_id: string | null
  is_systemic_origin: boolean
}

interface MissionRow {
  id: string
  name: string
  lead_auditor_id: string | null
  associate_id: string | null
  end_date: string | null
  cabinet_id: string
  client_id: string | null
}

const MAX_RESPONSE_DAYS = 90

const DEADLINE_DAYS: Record<string, number> = {
  major_nc: 90,
  minor_nc: 90,
  observation: 180,
}

function addDays(date: string | null, days: number): string | null {
  if (!date) return null
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return null
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Non autorise' }),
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
        JSON.stringify({ error: 'Non autorise' }),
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

    const { mission_id, response_days = DEFAULT_RESPONSE_DAYS } = await req.json()
    if (!mission_id) {
      return new Response(
        JSON.stringify({ error: 'mission_id requis' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!Number.isInteger(response_days) || response_days < 1 || response_days > MAX_RESPONSE_DAYS) {
      return refuse(`Le délai de réponse va de 1 à ${MAX_RESPONSE_DAYS} jours.`, 400)
    }

    const { data: mission } = await supabaseAdmin
      .from('missions')
      .select('id, name, lead_auditor_id, associate_id, end_date, cabinet_id, client_id')
      .eq('id', mission_id)
      .single<MissionRow>()

    if (!mission) {
      return new Response(
        JSON.stringify({ error: 'Mission introuvable' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (mission.lead_auditor_id !== callerProfile.id && mission.associate_id !== callerProfile.id) {
      return new Response(
        JSON.stringify({ error: 'Seuls le chef de mission et l\'associe peuvent generer le plan d\'action' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 1. Charger les assessments de la mission (pour resoudre control_id et controle)
    const { data: assessments, error: assessErr } = await supabaseAdmin
      .from('control_assessments')
      .select('id, control_id, controls:control_id(code, name)')
      .eq('mission_id', mission_id)
      .returns<AssessmentRow[]>()

    if (assessErr) {
      console.error('generate-action-plan assessments:', assessErr.message)
      return new Response(
        JSON.stringify({ error: 'Lecture des evaluations impossible' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const assessmentMap = new Map<string, AssessmentRow>()
    for (const a of assessments ?? []) assessmentMap.set(a.id, a)
    const assessmentIds = (assessments ?? []).map((a) => a.id)

    if (assessmentIds.length === 0) {
      return new Response(
        JSON.stringify({ created: 0, skipped: 0, total: 0, cars: [] }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 2. Charger les findings classifies (NC majeure / mineure / observation)
    const { data: findings, error: findingsErr } = await supabaseAdmin
      .from('assessment_findings')
      .select('id, assessment_id, classification, description, proposed_deadline, systemic_group_id, is_systemic_origin')
      .in('assessment_id', assessmentIds)
      .in('classification', ['major_nc', 'minor_nc', 'observation'])
      .order('ord', { ascending: true })
      .returns<FindingRow[]>()

    if (findingsErr) {
      console.error('generate-action-plan findings:', findingsErr.message)
      return new Response(
        JSON.stringify({ error: 'Lecture des findings impossible' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Constat systémique (Lot 2) : un groupe de répliques ne doit générer QU'UNE action
    // corrective (portée par la réplique d'origine) → on écarte les répliques non-origine.
    const candidates = (findings ?? []).filter((f) => !(f.systemic_group_id && f.is_systemic_origin === false))
    if (candidates.length === 0) {
      return new Response(
        JSON.stringify({ created: 0, skipped: 0, total: 0, cars: [] }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 3. CAR existantes pour idempotence + numerotation
    const { data: existing, error: existErr } = await supabaseAdmin
      .from('corrective_action_requests')
      .select('id, finding_id, assessment_id, code')
      .eq('mission_id', mission_id)

    if (existErr) {
      console.error('generate-action-plan existing:', existErr.message)
      return new Response(
        JSON.stringify({ error: 'Lecture des CAR existantes impossible' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const existingByFindingId = new Set(
      (existing ?? []).filter((c) => c.finding_id).map((c) => c.finding_id as string)
    )
    let nextSeq = 1
    for (const c of existing ?? []) {
      const m = /^CAR-(\d+)$/.exec(c.code)
      if (m) {
        const n = parseInt(m[1], 10)
        if (n >= nextSeq) nextSeq = n + 1
      }
    }

    const toCreate = candidates.filter((f) => !existingByFindingId.has(f.id))

    const responseDue = addDays(new Date().toISOString().slice(0, 10), response_days)
    let created = 0
    const inserted: { id: string; code: string }[] = []

    for (const f of toCreate) {
      const cls = f.classification
      const days = DEADLINE_DAYS[cls] ?? 90
      const deadline = f.proposed_deadline ?? addDays(mission.end_date, days)
      const code = `CAR-${String(nextSeq).padStart(3, '0')}`
      nextSeq += 1

      const description = (f.description && f.description.trim().length > 0)
        ? f.description
        : 'Constat a preciser.'

      const assess = assessmentMap.get(f.assessment_id)
      const ctrlCode = assess?.controls?.code ?? null
      const ctrlName = assess?.controls?.name ?? null
      const normRef = ctrlCode && ctrlName ? `${ctrlCode} (${ctrlName})` : (ctrlCode ?? ctrlName)

      const { data: insRow, error: insErr } = await supabaseAdmin
        .from('corrective_action_requests')
        .insert({
          mission_id,
          assessment_id: f.assessment_id,
          finding_id: f.id,
          code,
          finding_classification: cls,
          control_code: ctrlCode,
          control_name: ctrlName,
          description,
          normative_reference: normRef,
          deadline,
          response_due_date: responseDue,
          status: 'open',
          verification_status: 'pending',
          created_by: callerProfile.id,
        })
        .select('id, code')
        .single()

      if (insErr) {
        console.error('generate-action-plan insert:', insErr.message, code)
        continue
      }
      if (insRow) {
        created += 1
        inserted.push(insRow)
      }
    }

    const skipped = candidates.length - toCreate.length

    if (created > 0 && mission.client_id) {
      await informClientOfActions(supabaseAdmin, { ...mission, client_id: mission.client_id }, { kind: 'created', count: created })
    }

    return new Response(
      JSON.stringify({
        created,
        skipped,
        total: candidates.length,
        cars: inserted,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    console.error('generate-action-plan unexpected:', err)
    return new Response(
      JSON.stringify({ error: 'Erreur interne' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
