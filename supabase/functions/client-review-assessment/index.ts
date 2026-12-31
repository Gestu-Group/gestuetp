import { createClient } from 'npm:@supabase/supabase-js@2'
import { matchReceived, readNames } from '../_shared/action-proofs.ts'
import { logActivity } from '../_shared/audit-log.ts'
import { authenticateCaller } from '../_shared/auth.ts'
import { hasMissionRole } from '../_shared/client-approvers.ts'
import { makeRoom, prepareUploads } from '../_shared/client-files.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'
import { notifyMany } from '../_shared/notify.ts'

const BUCKET = 'observation-files'
const MAX_TEXT = 2000
const NOT_FOUND = 'Ce résultat n’est pas ouvert à vos observations.'
const REFUSED: Record<string, string> = {
  closed: 'L’audit est clôturé ou n’est plus à cette étape : les observations ne sont plus possibles.',
  correcting: 'L’équipe d’audit revoit déjà ce résultat. Vous pourrez réagir à la nouvelle version.',
  waiting: 'Une observation sur ce résultat attend déjà la réponse de l’équipe d’audit.',
}

const done = (body: Record<string, unknown>): Response =>
  new Response(JSON.stringify(body), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

/** Un seul fichier PDF. */
const onePdf = (files: unknown): string[] | null => {
  const names = readNames(files)
  return names?.length === 1 && names[0].toLowerCase().endsWith('.pdf') ? names : null
}

/**
 * Observation du client sur un résultat transmis. Elle n'est jamais obligatoire.
 * { step: 'prepare', assessment_id, files: [{ name }] } donne un droit d'envoi pour le document joint, puis
 * { step: 'submit', assessment_id, kind: 'reconsider' | 'reserve', text, files?: [{ path, name }] }.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)
    const caller = auth.profile

    const { step, assessment_id, kind, text: raw, files } = await req.json() as Record<string, unknown>
    if (typeof assessment_id !== 'string' || !assessment_id || (step !== 'prepare' && step !== 'submit')) return refuse('step et assessment_id requis', 400)
    if (step === 'submit' && kind !== 'reconsider' && kind !== 'reserve') return refuse('kind requis', 400)

    // Même réponse pour un résultat inconnu et pour celui d'un autre client.
    const { data: assessment, error: assessmentError } = await admin.from('control_assessments')
      .select('id, mission_id, control:controls(code)').eq('id', assessment_id).maybeSingle()
    if (assessmentError) { console.error('client-observation résultat:', assessmentError.message); return refuse(CHECK_FAILED, 500) }
    if (!assessment) return refuse(NOT_FOUND, 403)
    const { data: mission, error: missionError } = await admin.from('missions')
      .select('id, cabinet_id, client_id, status, lead_auditor_id, associate_id').eq('id', assessment.mission_id).maybeSingle()
    if (missionError) { console.error('client-observation mission:', missionError.message); return refuse(CHECK_FAILED, 500) }
    if (caller.role !== 'client' || !mission?.client_id || !(await hasMissionRole(admin, caller.id, mission, ['contributor', 'approver']))) return refuse(NOT_FOUND, 403)
    // Une réserve engage l'organisation auditée : elle figure au rapport.
    if (kind === 'reserve' && !(await hasMissionRole(admin, caller.id, mission, ['approver']))) {
      return refuse('Une réserve engage votre organisation : elle demande le rôle « Approbateur ».', 403)
    }
    if (mission.status !== 'client_review') return refuse(REFUSED.closed, 409)

    const folder = `${mission.id}/${assessment.id}/${caller.id}`
    if (step === 'prepare') {
      const names = onePdf(files)
      if (!names) return refuse('Joignez un seul document PDF, de 32 Mo au plus.', 400)
      const { data: saved, error: savedError } = await admin.from('result_contests').select('file_path').eq('assessment_id', assessment.id).not('file_path', 'is', null)
      if (savedError) { console.error('client-observation documents:', savedError.message); return refuse(CHECK_FAILED, 500) }
      if (!(await makeRoom(admin, BUCKET, folder, new Set((saved ?? []).map((f) => f.file_path))))) return refuse("Trop d'envois en cours pour ce résultat. Réessayez dans une heure.", 409)
      return done({ uploads: await prepareUploads(admin, BUCKET, folder, names) })
    }

    const text = typeof raw === 'string' ? raw.trim() : ''
    if (!text) return refuse('Écrivez votre explication avant d’envoyer.', 400)
    if (text.length > MAX_TEXT) return refuse(`Votre texte dépasse ${MAX_TEXT} caractères.`, 400)
    let file: { path: string; name: string; size: number } | null = null
    if (Array.isArray(files) && files.length > 0) {
      if (!onePdf(files)) return refuse('Joignez un seul document PDF, de 32 Mo au plus.', 400)
      const { data: objects, error: listError } = await admin.storage.from(BUCKET).list(folder, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } })
      if (listError) { console.error('client-observation fichier:', listError.message); return refuse(CHECK_FAILED, 500) }
      file = matchReceived(files, folder, objects.map((o) => ({ name: o.name, size: Number(o.metadata?.size ?? 0) })))?.[0] ?? null
      if (!file) return refuse("Votre document n'est pas arrivé. Joignez-le de nouveau.", 400)
    }

    const { data: outcome, error } = await admin.rpc('add_client_observation', {
      p_assessment: assessment.id, p_user: caller.id, p_kind: kind, p_text: text,
      p_file_path: file?.path ?? null, p_file_name: file?.name ?? null, p_file_size: file?.size ?? null,
    })
    if (error?.code === '23505') return refuse(REFUSED.waiting, 409)
    if (error) { console.error('client-observation:', error.message); return refuse("Votre observation n'a pas pu être enregistrée.", 500) }
    if (outcome !== 'ok') return refuse(REFUSED[String(outcome)] ?? REFUSED.closed, 409)

    // Relation imbriquée non typée : forme fixée par le select ci-dessus.
    const code = (assessment.control as unknown as { code?: string } | null)?.code ?? ''
    const label = kind === 'reserve' ? 'Réserve du client' : 'Demande de reconsidération'
    await logActivity(admin, {
      organizationId: mission.cabinet_id, actorUserId: caller.id, action: 'observation.received',
      targetType: 'assessment', targetId: assessment.id, targetLabel: code, summary: `${label}, contrôle ${code}`,
    })
    await notifyMany(admin, [mission.lead_auditor_id, mission.associate_id], {
      type: 'client_response', title: `${label} : ${code}`, body: text,
      link: `/missions/${mission.id}`, metadata: { mission_id: mission.id, assessment_id: assessment.id },
    })
    return done({ success: true })
  } catch (err) {
    console.error('client-review-assessment unexpected:', err instanceof Error ? err.message : err)
    return refuse('Erreur interne', 500)
  }
})
