import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { matchReceived, readNames } from '../_shared/action-proofs.ts'
import { logActivity } from '../_shared/audit-log.ts'
import { authenticateCaller } from '../_shared/auth.ts'
import { ACTION_ROLES } from '../_shared/client-actions.ts'
import { hasMissionRole } from '../_shared/client-approvers.ts'
import { makeRoom, prepareUploads } from '../_shared/client-files.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, MISSION_CLOSED, refuse } from '../_shared/mission-steps.ts'
import { notifyMany } from '../_shared/notify.ts'

const BUCKET = 'documents'
const NOT_FOUND = "Cette mission n'est pas ouverte à vos envois."
const NOT_WAITING = "Cette demande n'attend pas de document. Rechargez la page."
const BAD_FILES = 'Joignez de 1 à 5 fichiers à la fois : PDF, Word, Excel, CSV, texte ou image, 32 Mo au plus chacun.'

interface RequestRow {
  id: string
  status: string
  requested_by: string | null
  evidence_item_id: string | null
  evidence_catalog: { name: string; control_id: string }
}

interface NewFile { file_name: string; file_path: string; file_size: number | null; mime_type: string | null }

const done = (body: Record<string, unknown>): Response =>
  new Response(JSON.stringify(body), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

/** Fichiers arrivés dans le dossier de la personne, ou message de refus. */
async function readReceived(admin: SupabaseClient, folder: string, files: unknown): Promise<NewFile[] | string> {
  const { data: objects, error } = await admin.storage.from(BUCKET)
    .list(folder, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } })
  if (error) throw new Error(`fichiers: ${error.message}`)
  const received = matchReceived(files, folder, objects.map((o) => ({ name: o.name, size: Number(o.metadata?.size ?? 0) })))
  if (!received) return "Un fichier n'est pas arrivé. Renvoyez-le."
  const { data: known, error: knownError } = await admin.from('documents').select('id').in('file_path', received.map((f) => f.path)).limit(1)
  if (knownError) throw new Error(`doublons: ${knownError.message}`)
  if ((known ?? []).length > 0) return 'Ce fichier est déjà enregistré. Rechargez la page.'
  const types = new Map(objects.map((o) => [`${folder}/${o.name}`, typeof o.metadata?.mimetype === 'string' ? o.metadata.mimetype : null]))
  return received.map((f) => ({ file_name: f.name, file_path: f.path, file_size: f.size, mime_type: types.get(f.path) ?? null }))
}

/**
 * Document déposé par un client, libre ou en réponse à une demande de l'équipe (evidence_request_id) :
 * { step: 'prepare', mission_id, files: [{ name }] } puis { step: 'submit', mission_id, files: [{ path, name }], evidence_request_id? },
 * ou { step: 'link', mission_id, document_id, evidence_request_id } pour un document déjà au dossier.
 * Le statut de la demande est tenu par la base (migration 00409).
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)
    const caller = auth.profile

    const { step, mission_id, files, document_id, evidence_request_id } = await req.json() as Record<string, unknown>
    if (typeof mission_id !== 'string' || !mission_id || (step !== 'prepare' && step !== 'submit' && step !== 'link')) return refuse('step et mission_id requis', 400)

    // Même réponse pour une mission inconnue et pour celle d'un autre client.
    const { data: mission, error: missionError } = await admin
      .from('missions').select('id, status, cabinet_id, client_id, lead_auditor_id, associate_id').eq('id', mission_id).maybeSingle()
    if (missionError) { console.error('submit-client-document mission:', missionError.message); return refuse(CHECK_FAILED, 500) }
    if (!mission?.client_id || !(await hasMissionRole(admin, caller.id, mission, ACTION_ROLES))) return refuse(NOT_FOUND, 403)
    if (mission.status === 'closure') return refuse(MISSION_CLOSED, 409)

    const folder = `missions/${mission.id}/client/${caller.id}`
    if (step === 'prepare') {
      const names = readNames(files)
      if (!names) return refuse(BAD_FILES, 400)
      // Un collègue a pu lier un fichier de ce dossier à une demande : il est gardé aussi.
      const { data: known, error } = await admin.from('documents').select('file_path').eq('mission_id', mission.id).like('file_path', `${folder}/%`)
      if (error) { console.error('submit-client-document dossier:', error.message); return refuse(CHECK_FAILED, 500) }
      if (!(await makeRoom(admin, BUCKET, folder, new Set((known ?? []).map((d) => d.file_path))))) return refuse("Trop d'envois en cours. Réessayez dans une heure.", 409)
      return done({ uploads: await prepareUploads(admin, BUCKET, folder, names) })
    }

    let request: RequestRow | null = null
    if (typeof evidence_request_id === 'string' && evidence_request_id) {
      const { data, error } = await admin.from('mission_evidence_requests')
        .select('id, status, requested_by, evidence_item_id, evidence_catalog!inner(name, control_id)')
        .eq('id', evidence_request_id).eq('mission_id', mission.id).maybeSingle()
      if (error) { console.error('submit-client-document demande:', error.message); return refuse(CHECK_FAILED, 500) }
      // Relation imbriquée non typée : forme fixée par le select ci-dessus.
      request = data as unknown as RequestRow | null
      if (!request || !['pending', 'reissued', 'uploaded'].includes(request.status)) return refuse(NOT_WAITING, 409)
    }

    let received: NewFile[]
    if (step === 'link') {
      if (typeof document_id !== 'string' || !request) return refuse('document_id et evidence_request_id requis', 400)
      const { data, error } = await admin.from('documents')
        .select('file_name, file_path, file_size, mime_type').eq('id', document_id).eq('mission_id', mission.id).maybeSingle()
      if (error) { console.error('submit-client-document document:', error.message); return refuse(CHECK_FAILED, 500) }
      if (!data) return refuse("Ce document n'est plus au dossier. Rechargez la page.", 409)
      const { data: linked, error: linkedError } = await admin.from('documents')
        .select('id, evidence_request_id').eq('mission_id', mission.id).eq('file_path', data.file_path)
      if (linkedError) { console.error('submit-client-document liens:', linkedError.message); return refuse(CHECK_FAILED, 500) }
      if ((linked ?? []).some((d) => d.evidence_request_id === evidence_request_id)) return refuse('Ce document répond déjà à cette demande. Envoyez un autre fichier.', 409)
      received = [{ file_name: data.file_name, file_path: data.file_path, file_size: data.file_size, mime_type: data.mime_type }]
    } else {
      if (!readNames(files)) return refuse(BAD_FILES, 400)
      const result = await readReceived(admin, folder, files)
      if (typeof result === 'string') return refuse(result, 400)
      received = result
    }

    const { error: insertError } = await admin.from('documents').insert(received.map((f) => ({
      ...f,
      mission_id: mission.id,
      uploaded_by: caller.id,
      control_id: request?.evidence_catalog.control_id ?? null,
      evidence_request_id: request?.id ?? null,
      evidence_item_id: request?.evidence_item_id ?? null,
      description: request ? `[EVIDENCE:${request.evidence_catalog.name}]` : null,
    })))
    if (insertError) { console.error('submit-client-document:', insertError.message); return refuse("Votre document n'a pas pu être enregistré.", 500) }

    const label = request?.evidence_catalog.name ?? received[0].file_name
    const many = received.length > 1
    await logActivity(admin, {
      organizationId: mission.cabinet_id, actorUserId: caller.id,
      action: 'document.client_submitted', targetType: 'mission', targetId: mission.id, targetLabel: label,
      summary: `${received.length} fichier${many ? 's envoyés' : ' envoyé'} par le client`,
    })
    await notifyMany(admin, [mission.lead_auditor_id, mission.associate_id, request?.requested_by], {
      type: 'client_response', title: `Document reçu : ${label}`,
      body: many ? `Le client a envoyé ${received.length} fichiers.` : 'Le client a envoyé un fichier.',
      link: `/missions/${mission.id}?tab=overview`,
      metadata: { mission_id: mission.id },
    })
    return done({ success: true })
  } catch (err) {
    console.error('submit-client-document unexpected:', err instanceof Error ? err.message : err)
    return refuse('Erreur interne', 500)
  }
})
