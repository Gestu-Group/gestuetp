import { useState, useCallback } from 'react'
import { supabase } from '../../../lib/supabase'
import { useToast } from '../../../hooks/useToast'
import { callPortal } from '../../client-portal/missions/sendClientFiles'
import type { ClientNotice } from './interviewNotice'
import type { InterviewScheduleInsert, InterviewScheduleUpdate } from '../../../types/database.types'

// Le client Supabase v2 type emet "never" pour les inserts sur les tables de
// ce projet (PostgrestVersion 12 + types non synchronises). On utilise des
// casts unknown comme dans le reste du codebase (cf useSavePlanning).

type SupaResult = { error: { message: string } | null }
type SupaResultWithData<T> = { data: T | null; error: { message: string } | null }

interface CreateRelations {
  topicIds?: string[]
  actorIds?: string[]
}

interface UseInterviewsResult {
  createInterview: (data: InterviewScheduleInsert, relations?: CreateRelations) => Promise<boolean>
  /** Plusieurs entretiens d'un coup : le client reçoit un seul message. Rend le nombre créé. */
  createInterviews: (specs: { data: InterviewScheduleInsert; relations: CreateRelations }[]) => Promise<number>
  /** `notice` : ce qu'il faut annoncer au client, si le changement le concerne. */
  updateInterview: (id: string, data: InterviewScheduleUpdate, notice?: ClientNotice | null) => Promise<boolean>
  deleteInterview: (id: string) => Promise<boolean>
  saving: boolean
  error: string | null
}

export function useInterviews(onSuccess?: () => void): UseInterviewsResult {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()

  /** L'entretien est déjà enregistré : un avis en échec se signale, sans annuler. */
  const tellClient = useCallback(async (ids: string[], event: ClientNotice): Promise<void> => {
    const { error: failure } = await callPortal('notify-interview', ids.length > 1 ? { interview_ids: ids, event } : { interview_id: ids[0], event })
    if (!failure) return
    toast.error(ids.length > 1
      ? "Les entretiens sont enregistrés, mais le client n'a pas été prévenu. Prévenez-le directement."
      : "L'entretien est enregistré, mais le client n'a pas été prévenu. Prévenez-le directement.")
  }, [toast])

  const insertInterview = useCallback(async (data: InterviewScheduleInsert, relations?: CreateRelations): Promise<string | null> => {
    const ins = await (supabase.from('interview_schedules') as unknown as {
      insert: (v: Record<string, unknown>) => { select: (cols: string) => { single: () => Promise<SupaResultWithData<{ id: string }>> } }
    }).insert(data as unknown as Record<string, unknown>).select('id').single()
    if (ins.error || !ins.data) {
      console.error('createInterview:', ins.error?.message)
      setError('Erreur lors de la création de l’entretien.')
      return null
    }
    const interviewId = ins.data.id

    if (relations?.topicIds && relations.topicIds.length > 0) {
      const tIns = await (supabase.from('interview_topics') as unknown as {
        insert: (v: Record<string, unknown>[]) => Promise<SupaResult>
      }).insert(relations.topicIds.map((tid) => ({ interview_id: interviewId, topic_id: tid })))
      if (tIns.error) console.error('createInterview topics:', tIns.error.message)
    }
    if (relations?.actorIds && relations.actorIds.length > 0) {
      const aIns = await (supabase.from('interview_actors') as unknown as {
        insert: (v: Record<string, unknown>[]) => Promise<SupaResult>
      }).insert(relations.actorIds.map((aid) => ({ interview_id: interviewId, actor_id: aid })))
      if (aIns.error) console.error('createInterview actors:', aIns.error.message)
    }
    return interviewId
  }, [])

  const createInterview = useCallback(async (data: InterviewScheduleInsert, relations?: CreateRelations): Promise<boolean> => {
    setSaving(true)
    setError(null)
    const id = await insertInterview(data, relations)
    if (id) await tellClient([id], 'scheduled')
    setSaving(false)
    if (id) onSuccess?.()
    return id !== null
  }, [insertInterview, onSuccess, tellClient])

  const createInterviews = useCallback(async (specs: { data: InterviewScheduleInsert; relations: CreateRelations }[]): Promise<number> => {
    setSaving(true)
    setError(null)
    const ids: string[] = []
    for (const spec of specs) {
      const id = await insertInterview(spec.data, spec.relations)
      if (id) ids.push(id)
    }
    if (ids.length > 0) await tellClient(ids, 'scheduled')
    setSaving(false)
    onSuccess?.()
    return ids.length
  }, [insertInterview, onSuccess, tellClient])

  const updateInterview = useCallback(async (id: string, data: InterviewScheduleUpdate, notice?: ClientNotice | null): Promise<boolean> => {
    setSaving(true)
    setError(null)
    const up = await (supabase.from('interview_schedules') as unknown as {
      update: (v: Record<string, unknown>) => { eq: (col: string, val: string) => Promise<SupaResult> }
    }).update(data as unknown as Record<string, unknown>).eq('id', id)
    if (up.error) {
      console.error('updateInterview:', up.error.message)
      setError('Erreur lors de la mise à jour.')
      setSaving(false)
      return false
    }
    if (notice) await tellClient([id], notice)
    setSaving(false)
    onSuccess?.()
    return true
  }, [onSuccess, tellClient])

  const deleteInterview = useCallback(async (id: string): Promise<boolean> => {
    setSaving(true)
    setError(null)
    // La suppression et l'avis au client se font ensemble, côté serveur.
    const { error: failure } = await callPortal('notify-interview', { interview_id: id, event: 'deleted' })
    if (failure) {
      toast.error(failure)
      setSaving(false)
      return false
    }
    setSaving(false)
    onSuccess?.()
    return true
  }, [onSuccess, toast])

  return { createInterview, createInterviews, updateInterview, deleteInterview, saving, error }
}
