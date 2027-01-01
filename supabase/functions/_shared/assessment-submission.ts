import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

/** Règles de soumission communes à un contrôle seul et à un lot (migration 00424). */

export const NOTHING_FOUND = 'Dites d’abord ce que vous avez constaté.'
export const NA_REASON_REQUIRED = 'Dites pourquoi ce contrôle ne s’applique pas.'
export const GAP_REASON_REQUIRED = 'Une preuve attendue manque. Dites pourquoi vous soumettez sans elle.'
export const TEXT_TOO_LONG = 'Votre texte dépasse 2 000 caractères.'

const MAX_TEXT = 2000
const NA_REASONS = ['no_activity', 'outsourced', 'covered_elsewhere']
const GAP_REASONS = ['seen_on_site', 'replaced', 'unavailable']

const text = (v: unknown): string => typeof v === 'string' ? v.trim() : ''

export interface NaReason { na_reason: string; na_details: string }
/** Motif d'un contrôle non applicable, ou le message de refus. Les deux champs sont lus par le client. */
export function readNaReason(reason: unknown, details: unknown): NaReason | string {
  const na_reason = text(reason)
  const na_details = text(details)
  if (!NA_REASONS.includes(na_reason) || !na_details) return NA_REASON_REQUIRED
  return na_details.length > MAX_TEXT ? TEXT_TOO_LONG : { na_reason, na_details }
}

export interface GapReason { reason: string; details: string | null }
export function readGapReason(value: unknown): GapReason | string {
  // Corps de requête non typé : chaque champ est vérifié ci-dessous.
  const v = (typeof value === 'object' && value !== null ? value : {}) as { reason?: unknown; details?: unknown }
  const reason = text(v.reason)
  const details = text(v.details)
  if (!GAP_REASONS.includes(reason)) return GAP_REASON_REQUIRED
  return details.length > MAX_TEXT ? TEXT_TOO_LONG : { reason, details: details || null }
}

/** Preuves attendues et absentes, par contrôle. Une lecture en échec interrompt la soumission. */
export async function missingEvidence(admin: SupabaseClient, assessmentIds: string[]): Promise<Map<string, string[]> | null> {
  const missing = new Map<string, string[]>()
  // Par paquets : une réponse de la base est limitée à 1 000 lignes.
  for (let i = 0; i < assessmentIds.length; i += 50) {
    const { data, error } = await admin.rpc('assessment_evidence', { p_assessments: assessmentIds.slice(i, i + 50) })
    if (error) { console.error('[assessment-submission] preuves:', error.message); return null }
    for (const e of (data ?? []) as { assessment_id: string; name: string; expected: boolean; document_ids: string[] | null }[]) {
      if (e.expected && (e.document_ids ?? []).length === 0) missing.set(e.assessment_id, [...(missing.get(e.assessment_id) ?? []), e.name])
    }
  }
  return missing
}

/** Garde l'explication avec les noms des preuves absentes, ou efface celle d'une soumission précédente. */
export async function saveGap(admin: SupabaseClient, assessmentId: string, userId: string, names: string[], gap: GapReason | null): Promise<boolean> {
  const { error } = gap && names.length > 0
    ? await admin.from('assessment_evidence_gaps').upsert(
      { assessment_id: assessmentId, ...gap, evidence_names: names, created_by: userId, created_at: new Date().toISOString() }, { onConflict: 'assessment_id' })
    : await admin.from('assessment_evidence_gaps').delete().eq('assessment_id', assessmentId)
  if (error) console.error('[assessment-submission] explication:', error.message)
  return !error
}

/** Un contrôle soumis n'attend plus le client. */
export async function clearWaits(admin: SupabaseClient, assessmentIds: string[]): Promise<void> {
  if (assessmentIds.length === 0) return
  const { error } = await admin.from('assessment_waits').delete().in('assessment_id', assessmentIds)
  if (error) console.error('[assessment-submission] attente:', error.message)
}

/** Texte lu par le relecteur : ce que l'auditeur a corrigé après un renvoi. */
export function readCorrection(value: unknown): string | null | { tooLong: true } {
  const note = text(value)
  return note.length > MAX_TEXT ? { tooLong: true } : note || null
}
