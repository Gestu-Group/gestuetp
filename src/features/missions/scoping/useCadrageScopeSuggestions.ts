import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { normalizeAnswer } from '../fieldwork/right-rail/cadrageHint'

export interface ScopeSuggestion {
  control_id: string
  question_text: string
  answer: string
}

interface RuledLink { control_id: string; question: { code: string; text: string; scope_exclude_value: string } }

async function readSuggestions(missionId: string, signal: AbortSignal): Promise<ScopeSuggestion[]> {
  const inst = await supabase.from('questionnaire_instances').select('id').eq('mission_id', missionId).limit(1).abortSignal(signal)
  if (inst.error) throw new Error(inst.error.message)
  // Cast : la table ne porte pas `id` dans son type généré à la main.
  const instanceId = (inst.data?.[0] as { id: string } | undefined)?.id
  if (!instanceId) return []
  // Seules les questions qui portent une règle de périmètre, avec leurs contrôles liés.
  const [links, answers] = await Promise.all([
    supabase.from('question_controls').select('control_id, question:questions!inner(code, text, scope_exclude_value)').not('question.scope_exclude_value', 'is', null).abortSignal(signal),
    supabase.from('questionnaire_responses').select('question_code, response').eq('instance_id', instanceId).abortSignal(signal),
  ])
  const failure = links.error ?? answers.error
  if (failure) throw new Error(failure.message)
  // Casts : relation imbriquée et réponse en JSON, dont la forme est fixée par les select ci-dessus.
  const given = new Map(((answers.data ?? []) as unknown as { question_code: string; response: { value?: unknown } | null }[]).map((r) => [r.question_code, r.response?.value]))
  const byControl = new Map<string, ScopeSuggestion>()
  for (const { control_id, question: q } of (links.data ?? []) as unknown as RuledLink[]) {
    const value = given.get(q.code)
    if (value == null || byControl.has(control_id) || normalizeAnswer(value) !== normalizeAnswer(q.scope_exclude_value)) continue
    byControl.set(control_id, { control_id, question_text: q.text, answer: typeof value === 'boolean' ? (value ? 'Oui' : 'Non') : String(value) })
  }
  return [...byControl.values()]
}

/**
 * Contrôles que les réponses du client suggèrent d'exclure : la réponse vaut `scope_exclude_value`.
 * L'auditeur décide. Une lecture en échec ne propose rien : la partie reste utilisable.
 */
export function useCadrageScopeSuggestions(missionId: string): ScopeSuggestion[] {
  const [suggestions, setSuggestions] = useState<ScopeSuggestion[]>([])
  useEffect(() => {
    const ac = new AbortController()
    readSuggestions(missionId, ac.signal).then((s) => { if (!ac.signal.aborted) setSuggestions(s) }).catch((err: unknown) => {
      if (!ac.signal.aborted) console.error('useCadrageScopeSuggestions:', err instanceof Error ? err.message : err)
    })
    return () => ac.abort()
  }, [missionId])
  return suggestions
}
