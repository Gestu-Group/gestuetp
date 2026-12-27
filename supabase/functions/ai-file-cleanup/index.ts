import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

/**
 * Efface chez Anthropic les copies de documents devenues inutiles (migration 00397).
 * Tirée par pg_cron, avec un secret : aucun utilisateur ne l'appelle. Un échec laisse la copie
 * dans la file, donc elle est retentée au passage suivant.
 */
const BATCH = 50
const PARALLEL = 5

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let out = 0
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return out === 0
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

/** Null si la copie n'existe plus, sinon le motif d'échec. */
async function eraseFile(fileId: string, apiKey: string): Promise<string | null> {
  try {
    const res = await fetch(`https://api.anthropic.com/v1/files/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'files-api-2025-04-14' },
      signal: AbortSignal.timeout(10_000),
    })
    await res.body?.cancel()
    return res.ok || res.status === 404 ? null : `http_${res.status}`
  } catch (err) {
    return err instanceof Error ? err.name : 'inconnu'
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const given = req.headers.get('x-cron-secret')
    const expected = Deno.env.get('AI_CLEANUP_CRON_SECRET')
    if (!given || !expected || !timingSafeEqual(given, expected)) return json({ error: 'Non autorisé' }, 401)

    const apiKey = Deno.env.get('ANTHROPIC_API_KEY') ?? Deno.env.get('ANTHROPIC_KEY')
    if (!apiKey) return json({ error: 'Clé API IA non configurée' }, 500)
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    const { data, error } = await admin.from('ai_file_deletions')
      .select('file_id, attempts').is('deleted_at', null)
      .order('attempts').order('requested_at').limit(BATCH)
    if (error) { console.error('[ai-file-cleanup] lecture:', error.message); return json({ error: 'Lecture impossible' }, 500) }

    const rows = (data ?? []) as { file_id: string; attempts: number }[]
    let erased = 0
    for (let i = 0; i < rows.length; i += PARALLEL) {
      await Promise.all(rows.slice(i, i + PARALLEL).map(async (row) => {
        const failure = await eraseFile(row.file_id, apiKey)
        const now = new Date().toISOString()
        const { error: saveErr } = await admin.from('ai_file_deletions')
          .update({ attempts: row.attempts + 1, last_attempt_at: now, last_error: failure, deleted_at: failure ? null : now })
          .eq('file_id', row.file_id)
        if (saveErr) console.error('[ai-file-cleanup] suivi:', saveErr.message)
        if (failure) console.error(`[ai-file-cleanup] échec ${failure}, essai ${row.attempts + 1}`)
        else erased++
      }))
    }
    return json({ ok: erased === rows.length, erased, failed: rows.length - erased })
  } catch (err) {
    console.error('[ai-file-cleanup]', err instanceof Error ? err.message : 'inconnu')
    return json({ error: 'Erreur interne' }, 500)
  }
})
