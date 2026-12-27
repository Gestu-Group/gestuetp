import { docExclusion, type DocExposure } from '../_shared/ai-doc-exposure.ts'

export interface AnalysisDoc extends DocExposure {
  id: string
  file_name: string
  file_path: string
  file_size: number | null
  anthropic_file_id: string | null
  anthropic_file_kind: string | null
  evidence_request_id: string | null
  evidence_request?: { evidence_catalog: { control_id: string } | null } | null
}

interface PrepareOptions {
  hasConsent: boolean
  max: number
  supabaseUrl: string
  anonKey: string
  callerAuth: string
}

/**
 * Fait contrôler les documents qui ne l'ont jamais été, et préparer la copie de ceux qui peuvent
 * partir. Met à jour `docs` avec le résultat. Un échec laisse le document hors de l'analyse.
 */
export async function prepareDocuments(docs: AnalysisDoc[], opts: PrepareOptions): Promise<void> {
  const todo = docs.filter((d) => {
    const reason = docExclusion(d, opts.hasConsent)
    return reason === 'not_checked' || (reason === null && !d.anthropic_file_id)
  }).slice(0, opts.max)
  await Promise.all(todo.map((doc) => prepareOne(doc, opts)))
}

async function prepareOne(doc: AnalysisDoc, opts: PrepareOptions): Promise<void> {
  try {
    const res = await fetch(`${opts.supabaseUrl}/functions/v1/ai-documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': opts.callerAuth, 'apikey': opts.anonKey },
      body: JSON.stringify({ action: 'upload', document_id: doc.id, wait: true }),
    })
    if (!res.ok) {
      console.warn(`[smart-analyse] préparation refusée : status=${res.status}`)
      return
    }
    const out = await res.json() as DocExposure & { file_id?: string | null; kind?: string }
    doc.ai_sensitivity = out.ai_sensitivity ?? null
    doc.ai_secret_count = out.ai_secret_count ?? null
    doc.anthropic_file_id = out.file_id ?? null
    doc.anthropic_file_kind = out.kind ?? null
  } catch (err) {
    console.warn('[smart-analyse] préparation impossible :', err instanceof Error ? err.message : 'unknown')
  }
}
