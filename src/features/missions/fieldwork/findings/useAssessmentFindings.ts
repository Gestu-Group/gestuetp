import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '../../../../lib/supabase'
import type {
  AssessmentFinding,
  AssessmentFindingUpdate,
  FindingClassification,
  FindingPriority,
} from '../../../../types/database.types'

export type { AssessmentFinding, FindingClassification, FindingPriority }

export type FindingPatch = AssessmentFindingUpdate

export interface NewFindingInput extends FindingPatch {
  ai_generated?: boolean
}

export interface UseAssessmentFindingsReturn {
  findings: AssessmentFinding[]
  loading: boolean
  error: string | null
  /** La liste des constats est inconnue : ne pas la traiter comme vide. */
  loadFailed: boolean
  addFinding: (input?: NewFindingInput) => Promise<AssessmentFinding | null>
  updateFinding: (id: string, patch: FindingPatch) => Promise<boolean>
  /** Saisie au fil de l'eau : affichée tout de suite, enregistrée après une courte pause. */
  editFinding: (id: string, patch: FindingPatch) => void
  /** Enregistre maintenant la saisie en attente. */
  flush: () => Promise<boolean>
  textStatus: 'idle' | 'saving' | 'saved' | 'error'
  lastSavedAt: number | null
  deleteFinding: (id: string) => Promise<boolean>
  deleteAll: () => Promise<boolean>
  moveFinding: (id: string, direction: 'up' | 'down') => Promise<boolean>
  bulkInsertFromAi: (drafts: NewFindingInput[]) => Promise<number>
  refetch: () => Promise<void>
}

// Casts « as never » des mises à jour : le client typé refuse un correctif partiel, dont les champs sont fixés par FindingPatch.
const TABLE = 'assessment_findings'

export function useAssessmentFindings(assessmentId: string | null): UseAssessmentFindingsReturn {
  const [findings, setFindings] = useState<AssessmentFinding[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [textStatus, setTextStatus] = useState<UseAssessmentFindingsReturn['textStatus']>('idle')
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null)
  const pending = useRef(new Map<string, FindingPatch>())
  const timer = useRef<number | undefined>(undefined)
  const running = useRef<Promise<boolean>>(Promise.resolve(true))

  const refetch = useCallback(async (signal?: AbortSignal): Promise<void> => {
    if (!assessmentId) {
      setFindings([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    const query = supabase.from(TABLE)
      .select('*')
      .eq('assessment_id', assessmentId)
      .order('ord', { ascending: true })
      .returns<AssessmentFinding[]>()
    try {
      const result = await (signal ? query.abortSignal(signal) : query)
      if (signal?.aborted) return
      if (result.error) {
        console.error('[useAssessmentFindings] fetch:', result.error.message)
        setError('Vos constats ne se chargent pas. Réessayez dans un instant.')
        setLoadFailed(true)
        setLoading(false)
        return
      }
      // Une saisie pas encore enregistrée reste affichée.
      setFindings((result.data ?? []).map((f) => ({ ...f, ...pending.current.get(f.id) })))
      setLoadFailed(false)
      setLoading(false)
    } catch {
      if (signal?.aborted) return
      setError('Vos constats ne se chargent pas. Réessayez dans un instant.')
      setLoadFailed(true)
      setLoading(false)
    }
  }, [assessmentId])

  useEffect(() => {
    const ac = new AbortController()
    void refetch(ac.signal)
    return () => ac.abort()
  }, [refetch])

  const addFinding = useCallback(async (input?: NewFindingInput): Promise<AssessmentFinding | null> => {
    if (!assessmentId) return null
    const nextOrd = findings.length > 0 ? Math.max(...findings.map((f) => f.ord)) + 1 : 0
    const payload = {
      assessment_id: assessmentId,
      ord: nextOrd,
      classification: input?.classification ?? 'observation',
      description: input?.description ?? '',
      risk: input?.risk ?? null,
      recommendation: input?.recommendation ?? null,
      priority: input?.priority ?? null,
      proposed_deadline: input?.proposed_deadline ?? null,
      ai_generated: input?.ai_generated ?? false,
      evidence_item_id: input?.evidence_item_id ?? null,
    }
    const result = await supabase.from(TABLE)
      .insert(payload)
      .select()
      .single<AssessmentFinding>()
    if (result.error || !result.data) {
      console.error('[useAssessmentFindings] add:', result.error?.message)
      setError('Le constat n’a pas été ajouté. Réessayez dans un instant.')
      return null
    }
    setError(null)
    const newFinding = result.data
    setFindings((prev) => [...prev, newFinding].sort((a, b) => a.ord - b.ord))
    return newFinding
  }, [assessmentId, findings])

  const flush = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current)
    running.current = running.current.then(async () => {
      const batch = [...pending.current]
      if (batch.length === 0) return true
      pending.current = new Map()
      setTextStatus('saving')
      const saved = await Promise.all(batch.map(async ([id, patch]) => {
        const { data, error: failure } = await supabase.from(TABLE).update(patch as never).eq('id', id).select('id')
        if (!failure && (data ?? []).length > 0) return true
        console.error('[useAssessmentFindings] edit:', failure?.message ?? 'constat non modifiable')
        // Rien n'est perdu : la saisie repart au prochain essai, sous ce qui a été tapé depuis.
        pending.current.set(id, { ...patch, ...pending.current.get(id) })
        return false
      }))
      const ok = saved.every(Boolean)
      setTextStatus(ok ? 'saved' : 'error')
      if (ok) setLastSavedAt(Date.now())
      return ok
    })
    return running.current
  }, [])

  const editFinding = useCallback((id: string, patch: FindingPatch): void => {
    setFindings((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)))
    pending.current.set(id, { ...pending.current.get(id), ...patch })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { void flush() }, 700)
  }, [flush])

  // En quittant le contrôle, enregistrer ce qui vient d'être tapé.
  useEffect(() => () => { void flush() }, [flush])

  const updateFinding = useCallback(async (id: string, patch: FindingPatch): Promise<boolean> => {
    setFindings((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)))
    const result = await supabase.from(TABLE).update(patch as never).eq('id', id)
    if (result.error) {
      console.error('[useAssessmentFindings] update:', result.error.message)
      setError('Le constat n’a pas été enregistré. Réessayez dans un instant.')
      void refetch()
      return false
    }
    return true
  }, [refetch])

  const deleteFinding = useCallback(async (id: string): Promise<boolean> => {
    const previous = findings
    pending.current.delete(id)
    setFindings((prev) => prev.filter((f) => f.id !== id))
    const result = await supabase.from(TABLE).delete().eq('id', id)
    if (result.error) {
      console.error('[useAssessmentFindings] delete:', result.error.message)
      setError('Le constat n’a pas été supprimé. Réessayez dans un instant.')
      setFindings(previous)
      return false
    }
    return true
  }, [findings])

  const deleteAll = useCallback(async (): Promise<boolean> => {
    if (!assessmentId) return false
    window.clearTimeout(timer.current)
    pending.current.clear()
    const { error: failure } = await supabase.from(TABLE).delete().eq('assessment_id', assessmentId)
    if (failure) {
      console.error('[useAssessmentFindings] delete all:', failure.message)
      setError('Vos constats n’ont pas été supprimés. Réessayez dans un instant.')
      return false
    }
    setError(null)
    setFindings([])
    return true
  }, [assessmentId])

  const moveFinding = useCallback(async (id: string, direction: 'up' | 'down'): Promise<boolean> => {
    const idx = findings.findIndex((f) => f.id === id)
    if (idx < 0) return false
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1
    if (targetIdx < 0 || targetIdx >= findings.length) return false
    const a = findings[idx]
    const b = findings[targetIdx]
    setFindings((prev) => {
      const copy = [...prev]
      copy[idx] = { ...a, ord: b.ord }
      copy[targetIdx] = { ...b, ord: a.ord }
      return copy.sort((x, y) => x.ord - y.ord)
    })
    const r1 = await supabase.from(TABLE).update({ ord: b.ord }).eq('id', a.id)
    const r2 = await supabase.from(TABLE).update({ ord: a.ord }).eq('id', b.id)
    if (r1.error || r2.error) {
      console.error('[useAssessmentFindings] move:', r1.error?.message ?? r2.error?.message)
      void refetch()
      return false
    }
    return true
  }, [findings, refetch])

  const bulkInsertFromAi = useCallback(async (drafts: NewFindingInput[]): Promise<number> => {
    if (!assessmentId || drafts.length === 0) return 0
    const startOrd = findings.length > 0 ? Math.max(...findings.map((f) => f.ord)) + 1 : 0
    const payload = drafts.map((d, i) => ({
      assessment_id: assessmentId,
      ord: startOrd + i,
      classification: d.classification ?? 'observation',
      description: d.description ?? '',
      risk: d.risk ?? null,
      recommendation: d.recommendation ?? null,
      priority: d.priority ?? null,
      proposed_deadline: d.proposed_deadline ?? null,
      ai_generated: d.ai_generated ?? true,
    }))
    const result = await supabase.from(TABLE).insert(payload).select().returns<AssessmentFinding[]>()
    if (result.error || !result.data) {
      console.error('[useAssessmentFindings] bulk insert:', result.error?.message)
      setError('Les constats n’ont pas été ajoutés. Réessayez dans un instant.')
      return 0
    }
    setError(null)
    const inserted = result.data
    setFindings((prev) => [...prev, ...inserted].sort((a, b) => a.ord - b.ord))
    return inserted.length
  }, [assessmentId, findings])

  return {
    findings,
    loading,
    error,
    loadFailed,
    addFinding,
    updateFinding,
    editFinding,
    flush,
    textStatus,
    lastSavedAt,
    deleteFinding,
    deleteAll,
    moveFinding,
    bulkInsertFromAi,
    refetch,
  }
}
