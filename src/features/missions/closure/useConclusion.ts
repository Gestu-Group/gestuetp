import { useCallback, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { MissionClosureRequest } from '../../../types/database.types'
import type { MissionDetail } from '../useMissionDetail'
import type { ConclusionKey } from './auditConclusion'

export interface ConclusionDraft { conclusion: string | null; comment: string | null }

export interface ConclusionApi extends ConclusionDraft {
  /** Texte modifié et pas encore enregistré. */
  dirty: boolean
  saving: boolean
  failed: boolean
  setConclusion: (key: ConclusionKey) => void
  setComment: (text: string) => void
  /** Conclusion enregistrée, ou null en cas d'échec : la saisie reste à l'écran. */
  save: () => Promise<ConclusionDraft | null>
}

/** Conclusion d'audit : modifiable jusqu'à la clôture, ou une seule fois après si elle manquait. */
export function useConclusion(mission: MissionDetail, request: MissionClosureRequest | null): ConclusionApi {
  // Avant la clôture, la conclusion en préparation reste à part.
  const stored: ConclusionDraft = mission.status === 'closure'
    ? { conclusion: mission.audit_conclusion ?? null, comment: mission.audit_conclusion_comment ?? null }
    : { conclusion: request?.conclusion ?? null, comment: request?.comment ?? null }
  const [draft, setDraft] = useState<ConclusionDraft | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const current = draft ?? stored
  const dirty = draft !== null && (draft.conclusion !== stored.conclusion || (draft.comment ?? '') !== (stored.comment ?? ''))

  const save = useCallback(async (): Promise<ConclusionDraft | null> => {
    const next = { conclusion: current.conclusion, comment: current.comment?.trim() || null }
    setSaving(true)
    setFailed(false)
    const { data, error } = await supabase.rpc('save_audit_conclusion', { p_mission_id: mission.id, p_conclusion: next.conclusion ?? '', p_comment: next.comment })
    setSaving(false)
    if (error || data !== 'ok') {
      console.error('useConclusion:', error?.message ?? data)
      setFailed(true)
      return null
    }
    setDraft(next)
    return next
  }, [current.conclusion, current.comment, mission.id])

  return {
    ...current, dirty, saving, failed, save,
    setConclusion: (conclusion) => setDraft({ ...current, conclusion }),
    setComment: (comment) => setDraft({ ...current, comment }),
  }
}
