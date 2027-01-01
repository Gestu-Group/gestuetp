import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import type { MissionScopingNote } from '../../../../types/database.types'

export interface ClientNoteApi {
  /** Dernière version partagée ; null si aucune. */
  note: MissionScopingNote | null
  loading: boolean
  failed: boolean
  sending: boolean
  sendError: string | null
  respond: (agree: boolean, text: string) => Promise<boolean>
}

const RETRY = 'Votre réponse n’est pas envoyée. Réessayez dans un instant.'
const REFUSALS: Record<string, string> = {
  forbidden: 'Seul un approbateur de votre organisation peut répondre.',
  replaced: 'Une nouvelle version a été partagée. Rechargez la page pour la lire.',
  answered: 'Une réponse a déjà été envoyée pour cette version. Rechargez la page.',
  closed: 'La mission est clôturée : la note ne reçoit plus de réponse.',
  invalid: 'Décrivez le point à corriger, en 2 000 caractères au plus.',
}

/** Note de cadrage remise au client. L'ouvrir suffit à la marquer comme lue. */
export function useClientNote(missionId: string | undefined): ClientNoteApi {
  const [note, setNote] = useState<MissionScopingNote | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!missionId) return
    const ac = new AbortController()
    void supabase.from('mission_scoping_notes').select('*').eq('mission_id', missionId).order('version', { ascending: false }).limit(1)
      .abortSignal(ac.signal).maybeSingle().then(async ({ data, error }) => {
        if (ac.signal.aborted) return
        if (error) console.error('useClientNote:', error.message)
        setFailed(Boolean(error))
        setNote(data)
        setLoading(false)
        if (!data || data.read_at) return
        const { error: readError } = await supabase.rpc('mark_scoping_note_read', { p_note_id: data.id })
        if (readError) console.error('mark_scoping_note_read:', readError.message)
      })
    return () => ac.abort()
  }, [missionId, tick])

  const respond = useCallback(async (agree: boolean, text: string): Promise<boolean> => {
    if (!note) return false
    setSending(true)
    setSendError(null)
    const { data, error } = await supabase.rpc('respond_scoping_note', { p_note_id: note.id, p_agree: agree, p_text: text })
    setSending(false)
    if (error) console.error('respond_scoping_note:', error.message)
    if (error || data !== 'ok') { setSendError(REFUSALS[data ?? ''] ?? RETRY); return false }
    setTick((t) => t + 1)
    return true
  }, [note])

  return { note, loading, failed, sending, sendError, respond }
}
