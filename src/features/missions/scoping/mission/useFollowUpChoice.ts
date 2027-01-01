import { useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'

export interface FollowUpChoice {
  /** Null : pas encore lu, ou en échec. */
  followUp: boolean | null
  sent: boolean
  failed: boolean
  reload: () => void
}

/** Ce que devient le plan d'action. Sans choix enregistré, il est suivi. */
export function useFollowUpChoice(missionId: string, visible: boolean): FollowUpChoice {
  const [state, setState] = useState<Pick<FollowUpChoice, 'followUp' | 'sent' | 'failed'>>({ followUp: null, sent: false, failed: false })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!visible) return
    const ac = new AbortController()
    void supabase.from('mission_action_plans').select('follow_up, sent_at').eq('mission_id', missionId).abortSignal(ac.signal)
      .maybeSingle<{ follow_up: boolean; sent_at: string | null }>().then(({ data, error }) => {
        if (ac.signal.aborted) return
        if (error) { console.error('useFollowUpChoice:', error.message); setState({ followUp: null, sent: false, failed: true }); return }
        setState({ followUp: data?.follow_up ?? true, sent: Boolean(data?.sent_at), failed: false })
      })
    return () => ac.abort()
  }, [missionId, visible, attempt])
  return { ...state, reload: () => setAttempt((n) => n + 1) }
}
