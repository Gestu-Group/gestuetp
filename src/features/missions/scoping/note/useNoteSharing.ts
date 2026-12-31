import { useCallback, useEffect, useState } from 'react'
import { invokeEdgeFunction } from '../../../../lib/invokeEdgeFunction'
import { supabase } from '../../../../lib/supabase'
import type { ScopingNotePreview } from '../../../../types/database.types'

export interface NoteApprover { userId: string; name: string }
interface ShareRequest { commitments: string; limits: string; change_note: string | null; requested_from: string | null }

const RETRY = 'Réessayez dans un instant.'

async function readApprovers(missionId: string, signal: AbortSignal): Promise<NoteApprover[]> {
  const { data, error } = await supabase.from('client_mission_access').select('contact:client_portal_contacts!inner(user_id, contact_name)')
    .eq('mission_id', missionId).eq('permission', 'approver').abortSignal(signal)
  if (error) throw new Error(error.message)
  // Cast : relation imbriquée, dont la forme est fixée par le select ci-dessus.
  const rows = (data ?? []) as unknown as { contact: { user_id: string | null; contact_name: string } }[]
  return rows.flatMap(({ contact: c }) => (c.user_id ? [{ userId: c.user_id, name: c.contact_name }] : []))
}

export async function previewNote(missionId: string, commitments: string, limits: string): Promise<ScopingNotePreview | null> {
  const { data, error } = await supabase.rpc('preview_scoping_note', { p_mission_id: missionId, p_commitments: commitments, p_limits: limits })
  if (error) { console.error('preview_scoping_note:', error.message); return null }
  return data
}

export interface NoteSharing {
  /** Null pendant la lecture. */
  approvers: NoteApprover[] | null
  approversFailed: boolean
  /** Contenu actuel du cadrage, pour repérer un changement depuis le dernier partage. */
  current: ScopingNotePreview | null
  busy: boolean
  /** `informed` : personnes prévenues côté client. */
  share: (request: ShareRequest) => Promise<{ refusal: string | null; informed: number }>
  remind: () => Promise<string | null>
}

/** Personnes qui peuvent donner leur accord, contenu actuel de la note, partage et rappel. */
export function useNoteSharing(missionId: string, readKey: string, accessToken: number, onShared: () => void): NoteSharing {
  const [approvers, setApprovers] = useState<NoteApprover[] | null>(null)
  const [approversFailed, setApproversFailed] = useState(false)
  const [current, setCurrent] = useState<ScopingNotePreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const ac = new AbortController()
    readApprovers(missionId, ac.signal).then((a) => { if (!ac.signal.aborted) { setApprovers(a); setApproversFailed(false) } }).catch((err: unknown) => {
      if (ac.signal.aborted) return
      console.error('useNoteSharing:', err instanceof Error ? err.message : err)
      setApproversFailed(true)
      setApprovers([])
    })
    return () => ac.abort()
  }, [missionId, accessToken])

  // L'aperçu est relu quand le cadrage enregistré change (dates, mission, interlocuteurs).
  useEffect(() => {
    let ignore = false
    void previewNote(missionId, '', '').then((c) => { if (!ignore) setCurrent(c) })
    return () => { ignore = true }
  }, [missionId, readKey, tick])

  const call = useCallback(async (scoping_note: Record<string, unknown>, failure: string): Promise<{ refusal: string | null; informed: number }> => {
    setBusy(true)
    const res = await invokeEdgeFunction<{ informed?: number }>('remind-client', { mission_id: missionId, scoping_note })
    setBusy(false)
    if (res.ok) return { refusal: null, informed: res.data?.informed ?? 0 }
    return { refusal: res.status && res.error ? res.error : `${failure} ${RETRY}`, informed: 0 }
  }, [missionId])

  const share = useCallback(async (request: ShareRequest) => {
    const result = await call({ action: 'share', ...request, expected: current?.fingerprint ?? null }, 'La note n’est pas partagée.')
    // Même refusé : un collègue a pu modifier le cadrage ou partager une version.
    setTick((t) => t + 1)
    onShared()
    return result
  }, [call, current, onShared])
  const remind = useCallback(async () => (await call({ action: 'remind' }, 'Le rappel n’est pas parti.')).refusal, [call])
  return { approvers, approversFailed, current, busy, share, remind }
}
