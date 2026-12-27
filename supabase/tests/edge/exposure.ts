/** Ce qui part vers l'IA : un document bloqué, illisible sans accord ou jamais contrôlé ne sort pas. */
import { CRON_SECRET, type Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

const doc = (name: string, more: Record<string, unknown>): Record<string, unknown> =>
  ({ id: name, file_name: `${name}.pdf`, file_path: `p/${name}`, file_size: 10, anthropic_file_id: `copie-${name}`, anthropic_file_kind: 'document', ai_sensitivity: 'faible', ai_secret_count: 0, ...more })
const team = (docs: Record<string, unknown>[], more: Partial<Persona> = {}): Partial<Persona> => ({ team: true, perms: ['*'], docs, ...more })
const consent = { row: { ai_consent_override: true } }

const analyse = { body: { mission_id: 'm', control_id: 'k', control_code: 'k', control_name: 'n' } }
const mine = doc('piece', { control_id: 'k' })
const secret = { ai_sensitivity: 'elevee', ai_secret_count: 1 }
const unchecked = { ai_sensitivity: null, ai_secret_count: null, anthropic_file_id: null }

const smartAnalyse: Omit<Scenario, 'fn' | 'call'>[] = [
  { label: 'contexte avec secret, déjà copié', persona: team([mine, doc('interdit', secret)]), want: 'accepté', leaves: ['copie-piece'], stays: ['interdit'] },
  { label: 'contexte avec secret, original seul', persona: team([mine, doc('interdit', { ...secret, anthropic_file_id: null })]), want: 'accepté', leaves: ['copie-piece'], stays: ['interdit', '"url"'] },
  { label: 'contexte sensible, accord retiré', persona: team([mine, doc('interdit', { ai_sensitivity: 'elevee' })]), want: 'accepté', leaves: ['copie-piece'], stays: ['interdit'] },
  { label: 'contexte illisible, sans accord', persona: team([mine, doc('interdit', { ai_sensitivity: 'non_inspecte' })]), want: 'accepté', leaves: ['copie-piece'], stays: ['interdit'] },
  { label: 'contexte illisible, avec accord', persona: team([mine, doc('scan', { ai_sensitivity: 'non_inspecte' })], consent), want: 'accepté', leaves: ['copie-piece', 'copie-scan'] },
  { label: 'auditeur prévenu des documents écartés', persona: team([mine, doc('interdit', secret)]), want: 'retenu', text: '"excluded_documents":[{"file_name":"interdit.pdf","reason":"blocked"}]' },
  { label: 'pièce du contrôle avec secret', persona: team([doc('interdit', { ...secret, control_id: 'k' })]), want: 'retenu', text: 'blocked', stays: ['/v1/'] },
  { label: 'pièce du contrôle illisible, sans accord', persona: team([doc('interdit', { ai_sensitivity: 'non_inspecte', control_id: 'k' })]), want: 'retenu', text: 'consent_required', stays: ['/v1/'] },
  { label: 'pièce jamais contrôlée, puis bloquée', persona: team([doc('interdit', { ...unchecked, control_id: 'k' })], { scan: { ...secret, skipped_reason: 'blocked' } }), want: 'retenu', text: 'blocked', stays: ['/v1/'] },
  { label: 'pièce jamais contrôlée, puis masquée', persona: team([doc('original', { ...unchecked, control_id: 'k' })], { scan: { ai_sensitivity: 'moyenne', ai_secret_count: 0, file_id: 'copie-masquee', kind: 'document' } }), want: 'accepté', leaves: ['copie-masquee'], stays: ['"url"'] },
  { label: 'contrôle en panne', persona: team([doc('interdit', { ...unchecked, control_id: 'k' })], { scan: {} }), want: 'accepté', leaves: ['/v1/messages'], stays: ['interdit', '"url"'] },
]

const upload = { body: { action: 'upload', document_id: 'd', wait: true } }
const stored = (file: string, content: string, more: Partial<Persona> = {}): Partial<Persona> =>
  team([doc('d', { ...unchecked, file_name: file })], { stored: content, ...more })
/** Une page blanche : comme un document scanné, elle ne contient aucun texte à contrôler. */
const SCANNED_PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 9 9]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'
const questionnaire = { body: { mission_id: 'm', questions: [{ code: 'q', label: 't' }] } }
const withSummary = { ai_metadata: { signatures: [], key_topics: [], synthesis: 'resume-interdit' }, ai_extracted_at: '2026-01-01' }

export const EXPOSURE: Scenario[] = [
  ...smartAnalyse.map((s): Scenario => ({ ...s, fn: 'smart-analyse', call: analyse })),
  { fn: 'ai-documents', label: 'dépôt avec secret', persona: stored('a.txt', 'password = "Tr0ub4dor&3xyz"'), call: upload, want: 'retenu', text: 'blocked', stays: ['/v1/'] },
  { fn: 'ai-documents', label: 'dépôt ordinaire', persona: stored('a.txt', 'Politique de sauvegarde.'), call: upload, want: 'retenu', text: 'copie-neuve', leaves: ['Politique de sauvegarde'] },
  { fn: 'ai-documents', label: 'PDF scanné, sans accord', persona: stored('a.pdf', SCANNED_PDF), call: upload, want: 'retenu', text: 'non_inspecte', stays: ['/v1/'] },
  { fn: 'ai-documents', label: 'PDF scanné, avec accord', persona: stored('a.pdf', SCANNED_PDF, consent), call: upload, want: 'retenu', text: 'copie-neuve', leaves: ['/v1/files'] },
  { fn: 'ai-documents', label: 'analyse directe avec secret', persona: team([doc('interdit', secret)]), call: { body: { action: 'analyze', file_ids: ['copie-interdit'], prompt: 'p', mission_id: 'm' } }, want: 'retenu', text: 'blocked', stays: ['/v1/'] },
  { fn: 'extract-document-metadata', label: 'sensible, sans accord', persona: team([doc('d', { ai_sensitivity: 'elevee', ai_extracted_at: null })]), call: { body: { document_id: 'd' } }, want: 'retenu', text: 'consent_required', stays: ['/v1/'] },
  { fn: 'smart-questionnaire', label: 'document avec secret et son résumé', persona: team([doc('piece', { ...withSummary, ai_metadata: { signatures: [], key_topics: [], synthesis: 'ok' } }), doc('interdit', { ...withSummary, ...secret })]), call: questionnaire, want: 'accepté', leaves: ['copie-piece'], stays: ['interdit'] },
  { fn: 'ai-file-cleanup', label: 'copie à effacer', persona: { docs: [], row: { file_id: 'copie-x', attempts: 0 } }, call: { anonymous: true, body: {}, headers: { 'x-cron-secret': CRON_SECRET } }, want: 'retenu', text: '"erased":1', leaves: ['DELETE /v1/files/copie-x'] },
]
