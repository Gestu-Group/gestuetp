import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { matchReceived, newProofPath, PROOF_BUCKET, proofFolder, readNames } from '../_shared/action-proofs.ts'
import { logActivity } from '../_shared/audit-log.ts'
import { authenticateCaller } from '../_shared/auth.ts'
import { ACTION_ROLES, MAX_TEXT, personName } from '../_shared/client-actions.ts'
import { hasMissionRole } from '../_shared/client-approvers.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'
import { notifyMany } from '../_shared/notify.ts'

const NOT_FOUND = "Cette action n'est pas ouverte à votre réponse."
const NOT_WAITING = "Cette action n'attend pas de preuve. Rechargez la page."
const BAD_FILES = 'Joignez de 1 à 5 fichiers : PDF, Word, Excel, CSV, texte ou image, 32 Mo au plus chacun.'

/** Fichiers envoyés mais pas encore déclarés, par personne et par action. */
const MAX_LOOSE_FILES = 20

const done = (body: Record<string, unknown>): Response =>
  new Response(JSON.stringify(body), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

/** Un droit d'envoi par fichier, à un emplacement choisi ici. Il ne permet pas de remplacer un fichier. */
async function prepareUploads(admin: SupabaseClient, folder: string, names: string[]): Promise<{ path: string; token: string }[]> {
  return await Promise.all(names.map(async (name) => {
    const { data, error } = await admin.storage.from(PROOF_BUCKET).createSignedUploadUrl(newProofPath(folder, name))
    if (error) throw new Error(`envoi: ${error.message}`)
    return { path: data.path, token: data.token }
  }))
}

/**
 * Retire les fichiers déposés il y a plus d'une heure et jamais joints à une preuve.
 * Faux si le dossier reste trop plein : une personne ne peut pas le remplir sans fin.
 */
async function makeRoom(admin: SupabaseClient, folder: string, actionId: string): Promise<boolean> {
  const [{ data: objects, error: listError }, { data: proofs, error: proofsError }] = await Promise.all([
    admin.storage.from(PROOF_BUCKET).list(folder, { limit: 100 }),
    admin.from('corrective_action_proofs').select('file_path').eq('action_id', actionId),
  ])
  if (listError || proofsError) throw new Error(`dossier: ${(listError ?? proofsError)?.message}`)
  const kept = new Set((proofs ?? []).map((p) => p.file_path))
  const loose = objects.filter((o) => !kept.has(`${folder}/${o.name}`))
  const expired = loose.filter((o) => o.created_at !== null && Date.parse(o.created_at) < Date.now() - 3_600_000)
  if (expired.length > 0) {
    const { error } = await admin.storage.from(PROOF_BUCKET).remove(expired.map((o) => `${folder}/${o.name}`))
    if (error) console.error('submit-car-proof nettoyage:', error.message)
  }
  return loose.length - expired.length < MAX_LOOSE_FILES
}

/**
 * Preuve de réalisation d'une action corrective, en deux temps :
 * { step: 'prepare', car_id, files: [{ name }] } puis { step: 'submit', car_id, comment?, files: [{ path, name }] }.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const auth = await authenticateCaller(admin, req)
    if (!auth.ok) return refuse(auth.message, auth.status)
    const caller = auth.profile

    const { step, car_id, files, comment: raw } = await req.json() as Record<string, unknown>
    if (typeof car_id !== 'string' || !car_id || (step !== 'prepare' && step !== 'submit')) return refuse('step et car_id requis', 400)

    // Même réponse pour une action inconnue et pour celle d'un autre client.
    const { data: car, error: carError } = await admin
      .from('corrective_action_requests').select('id, code, mission_id, status').eq('id', car_id).maybeSingle()
    if (carError) { console.error('submit-car-proof action:', carError.message); return refuse(CHECK_FAILED, 500) }
    if (!car?.mission_id) return refuse(NOT_FOUND, 403)
    const { data: mission, error: missionError } = await admin
      .from('missions').select('id, cabinet_id, client_id, lead_auditor_id, associate_id').eq('id', car.mission_id).maybeSingle()
    if (missionError) { console.error('submit-car-proof mission:', missionError.message); return refuse(CHECK_FAILED, 500) }
    if (!mission?.client_id || !(await hasMissionRole(admin, caller.id, mission, ACTION_ROLES))) return refuse(NOT_FOUND, 403)
    if (car.status !== 'in_progress') return refuse(NOT_WAITING, 409)

    const names = readNames(files)
    if (!names) return refuse(BAD_FILES, 400)
    const folder = proofFolder(mission.id, car.id, caller.id)
    if (step === 'prepare') {
      if (!(await makeRoom(admin, folder, car.id))) return refuse("Trop d'envois en cours pour cette action. Réessayez dans une heure.", 409)
      return done({ uploads: await prepareUploads(admin, folder, names) })
    }

    const comment = typeof raw === 'string' ? raw.trim() : ''
    if (comment.length > MAX_TEXT) return refuse(`Votre texte dépasse ${MAX_TEXT} caractères.`, 400)
    const { data: objects, error: listError } = await admin.storage.from(PROOF_BUCKET)
      .list(folder, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } })
    if (listError) { console.error('submit-car-proof fichiers:', listError.message); return refuse(CHECK_FAILED, 500) }
    const received = matchReceived(files, folder, objects.map((o) => ({ name: o.name, size: Number(o.metadata?.size ?? 0) })))
    if (!received) return refuse("Un fichier n'est pas arrivé. Renvoyez votre preuve.", 400)

    const { data: profile } = await admin.from('users').select('first_name, last_name').eq('id', caller.id).maybeSingle()
    const { data: saved, error } = await admin.rpc('submit_action_proof', {
      p_action: car.id, p_user: caller.id, p_name: personName(profile), p_comment: comment || null, p_files: received,
    })
    // 23505 : fichier déjà joint à une preuve précédente.
    if (error?.code === '23505') return refuse("Un fichier fait déjà partie d'une preuve envoyée. Joignez-le de nouveau.", 409)
    if (error) { console.error('submit-car-proof:', error.message); return refuse("Votre preuve n'a pas pu être enregistrée.", 500) }
    if (saved !== true) return refuse(NOT_WAITING, 409)

    await logActivity(admin, {
      organizationId: mission.cabinet_id, actorUserId: caller.id,
      action: 'action_plan.proof_submitted', targetType: 'action_plan', targetId: car.id, targetLabel: car.code,
      summary: `Preuve envoyée par le client, action ${car.code}`,
    })
    await notifyMany(admin, [mission.lead_auditor_id, mission.associate_id], {
      type: 'car', title: `Preuve à vérifier : ${car.code}`,
      body: "Le client déclare l'action terminée. Vérifiez sa preuve pour la clore.",
      link: `/missions/${mission.id}`,
      metadata: { mission_id: mission.id, action_id: car.id },
    })
    return done({ success: true })
  } catch (err) {
    console.error('submit-car-proof unexpected:', err instanceof Error ? err.message : err)
    return refuse('Erreur interne', 500)
  }
})
