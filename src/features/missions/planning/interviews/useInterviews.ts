import { useCallback, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import { useToast } from '../../../../hooks/useToast'
import { callPortal } from '../../../client-portal/missions/sendClientFiles'
import type { InterviewScheduleInsert, InterviewScheduleUpdate, InterviewStatus } from '../../../../types/database.types'
import { STATUS_NOTICE, type ClientNotice } from './interviewNotice'

export type InterviewValues = Omit<InterviewScheduleInsert, 'mission_id' | 'id'>
export interface InterviewLinks { actorIds: string[]; controlIds: string[] }

export interface InterviewsApi {
  /** Rend l'identifiant de l'entretien dès qu'il existe : un nouvel essai ne crée pas de doublon. */
  save: (id: string | null, values: InterviewValues, links: InterviewLinks, notice: ClientNotice | null) => Promise<{ id: string | null; ok: boolean }>
  setStatus: (id: string, status: InterviewStatus) => Promise<void>
  remove: (id: string) => Promise<boolean>
  saving: boolean
}

async function writeRow(missionId: string, id: string | null, values: InterviewValues): Promise<string> {
  if (id) {
    const { error } = await supabase.from('interview_schedules').update({ ...values }).eq('id', id)
    if (error) throw new Error(`entretien: ${error.message}`)
    return id
  }
  const { data, error } = await supabase.from('interview_schedules').insert({ mission_id: missionId, ...values }).select('id').single()
  if (error || !data) throw new Error(`entretien: ${error?.message ?? 'réponse vide'}`)
  return data.id
}

async function writeActors(id: string, wanted: string[]): Promise<void> {
  const { data, error } = await supabase.from('interview_actors').select('actor_id').eq('interview_id', id)
  if (error) throw new Error(`interlocuteurs: ${error.message}`)
  const current = (data ?? []).map((r) => r.actor_id)
  const gone = current.filter((a) => !wanted.includes(a))
  const added = wanted.filter((a) => !current.includes(a))
  if (gone.length > 0) {
    const { error: failure } = await supabase.from('interview_actors').delete().eq('interview_id', id).in('actor_id', gone)
    if (failure) throw new Error(`interlocuteurs: ${failure.message}`)
  }
  if (added.length > 0) {
    const { error: failure } = await supabase.from('interview_actors').insert(added.map((actor_id) => ({ interview_id: id, actor_id })))
    if (failure) throw new Error(`interlocuteurs: ${failure.message}`)
  }
}

export function useInterviews(missionId: string, onChange: () => void): InterviewsApi {
  const [saving, setSaving] = useState(false)
  const toast = useToast()

  /** L'entretien est déjà enregistré : un avis en échec se signale, sans annuler. */
  const tellClient = useCallback(async (id: string, event: ClientNotice): Promise<void> => {
    const { error } = await callPortal('notify-interview', { interview_id: id, event })
    if (error) toast.error("L'entretien est enregistré, mais le client n'a pas été prévenu. Prévenez-le directement.")
  }, [toast])

  const save = useCallback<InterviewsApi['save']>(async (id, values, links, notice) => {
    setSaving(true)
    let saved = id
    try {
      saved = await writeRow(missionId, id, values)
      await writeActors(saved, links.actorIds)
      const { data, error } = await supabase.rpc('set_interview_controls', { p_interview_id: saved, p_control_ids: links.controlIds })
      if (error || data !== 'ok') throw new Error(`contrôles: ${error?.message ?? data}`)
    } catch (err: unknown) {
      console.error('useInterviews:', err instanceof Error ? err.message : err)
      setSaving(false)
      onChange()
      return { id: saved, ok: false }
    }
    if (notice) await tellClient(saved, notice)
    setSaving(false)
    onChange()
    return { id: saved, ok: true }
  }, [missionId, onChange, tellClient])

  const setStatus = useCallback(async (id: string, status: InterviewStatus): Promise<void> => {
    setSaving(true)
    const patch: InterviewScheduleUpdate = { status }
    const { error } = await supabase.from('interview_schedules').update({ ...patch }).eq('id', id)
    if (error) {
      console.error('useInterviews:', error.message)
      toast.error('L’entretien n’a pas changé. Réessayez dans un instant.')
    } else {
      const notice = STATUS_NOTICE[status]
      if (notice) await tellClient(id, notice)
    }
    setSaving(false)
    onChange()
  }, [onChange, tellClient, toast])

  const remove = useCallback(async (id: string): Promise<boolean> => {
    setSaving(true)
    // La suppression et l'avis au client se font ensemble, côté serveur.
    const { error } = await callPortal('notify-interview', { interview_id: id, event: 'deleted' })
    if (error) toast.error(error)
    setSaving(false)
    onChange()
    return !error
  }, [onChange, toast])

  return { save, setStatus, remove, saving }
}
