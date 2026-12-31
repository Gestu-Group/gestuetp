import { personName } from '../_shared/client-actions.ts'
import { ALL_ROLES, informContacts } from '../_shared/client-approvers.ts'
import { makeRoom } from '../_shared/client-files.ts'
import { CHECK_FAILED, refuse } from '../_shared/mission-steps.ts'
import { type ClosureContext, done, logMission } from './context.ts'

/** Rapport final : enregistré une seule fois après la clôture, puis remis au client. */

const BUCKET = 'mission-reports'
const MAX_BYTES = 50 * 1024 * 1024
const ALREADY = 'Le rapport final est déjà enregistré : il ne change plus.'

interface ReportRow { id: string; file_path: string | null; delivered_at: string | null }

/** Rapport de la mission, ou un refus si elle n'est pas prête. */
async function finalReport({ admin, mission }: ClosureContext): Promise<ReportRow | Response> {
  if (mission.status !== 'closure') return refuse('Le rapport final s’enregistre après la clôture.', 409)
  if (!mission.audit_conclusion) return refuse('Enregistrez la conclusion d’audit avant le rapport final.', 409)
  const { data, error } = await admin.from('reports').select('id, file_path, delivered_at')
    .eq('mission_id', mission.id).eq('format', 'pdf').order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (error) { console.error('report:', error.message); return refuse(CHECK_FAILED, 500) }
  return data ?? refuse('Aucun rapport n’est attendu pour cette mission.', 409)
}

export async function prepareReport(ctx: ClosureContext): Promise<Response> {
  const report = await finalReport(ctx)
  if (report instanceof Response) return report
  if (report.file_path) return refuse(ALREADY, 409)
  if (!(await makeRoom(ctx.admin, BUCKET, ctx.mission.id, new Set()))) return refuse('Trop d’envois en cours. Réessayez dans une heure.', 409)
  // Emplacement choisi ici, sans remplacement possible.
  const { data, error } = await ctx.admin.storage.from(BUCKET).createSignedUploadUrl(`${ctx.mission.id}/${crypto.randomUUID()}.pdf`)
  if (error) { console.error('report upload:', error.message); return refuse(CHECK_FAILED, 500) }
  return done({ path: data.path, token: data.token })
}

export async function saveReport(ctx: ClosureContext, { path, deliver }: Record<string, unknown>): Promise<Response> {
  const { admin, mission, callerId } = ctx
  const report = await finalReport(ctx)
  if (report instanceof Response) return report
  if (report.file_path) return refuse(ALREADY, 409)
  if (typeof path !== 'string' || !new RegExp(`^${mission.id}/[0-9a-f-]{36}\\.pdf$`).test(path)) return refuse('Fichier inattendu', 400)

  const { data: file, error: readError } = await admin.storage.from(BUCKET).download(path)
  if (readError || !file) { console.error('report file:', readError?.message); return refuse('Le rapport n’est pas arrivé. Réessayez.', 400) }
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.length === 0 || bytes.length > MAX_BYTES || new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') return refuse('Le fichier reçu n’est pas un rapport PDF.', 400)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const sha256 = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')

  const { data: saved, error } = await admin.from('reports')
    .update({ file_path: path, file_sha256: sha256, file_size: bytes.length, saved_by: callerId, saved_at: new Date().toISOString() })
    .eq('id', report.id).is('file_path', null).select('id')
  if (error) { console.error('report save:', error.message); return refuse('Le rapport final n’a pas pu être enregistré.', 500) }
  if (!saved || saved.length === 0) return refuse(ALREADY, 409)
  await logMission(ctx, 'report.saved', 'Rapport final enregistré', { sha256, size: bytes.length })
  if (deliver !== true) return done({ delivered: false })
  return await release(ctx, report.id)
}

export async function deliverReport(ctx: ClosureContext): Promise<Response> {
  const report = await finalReport(ctx)
  if (report instanceof Response) return report
  if (!report.file_path) return refuse('Enregistrez d’abord le rapport final.', 409)
  if (report.delivered_at) return refuse('Le rapport a déjà été remis au client.', 409)
  return await release(ctx, report.id)
}

async function release(ctx: ClosureContext, reportId: string): Promise<Response> {
  const { admin, mission, callerId } = ctx
  const { data: delivered, error } = await admin.from('reports')
    .update({ delivered_by: callerId, delivered_at: new Date().toISOString() })
    .eq('id', reportId).is('delivered_at', null).select('id')
  if (error) { console.error('report deliver:', error.message); return refuse('Le rapport est enregistré, mais n’a pas pu être remis au client. Réessayez.', 500) }
  if (!delivered || delivered.length === 0) return refuse('Le rapport a déjà été remis au client.', 409)
  await logMission(ctx, 'report.delivered', 'Rapport final remis au client')
  if (mission.client_id && mission.client_id !== mission.cabinet_id) {
    const { data: person } = await admin.from('users').select('first_name, last_name').eq('id', callerId).maybeSingle()
    await informContacts(admin, mission, ALL_ROLES, { kind: 'report', by: personName(person) })
  }
  return done({ delivered: true })
}
