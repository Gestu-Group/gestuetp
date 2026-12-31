import { useCallback, useEffect } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { AUDITOR_FORBIDDEN_TABS, clientResponseTab, parseMissionTab, type MissionTab, type TargetAssessment } from './missionTab'

interface UseMissionTabResult {
  activeTab: MissionTab
  setActiveTab: (tab: MissionTab) => void
  /** Évaluation à ouvrir dans les Travaux. */
  assessmentId: string | null
  /** Contrôle dont l'observation du client est à ouvrir. */
  observedId: string | null
  openAssessment: (assessmentId: string) => void
  /** Change à chaque arrivée sur une évaluation, même si l'onglet Travaux est déjà affiché. */
  visitKey: string
  /** L'onglet n'est pas encore choisi. */
  choosing: boolean
}

/** L'onglet et le contrôle ouverts sont dans l'adresse : une notification mène droit à l'action. */
export function useMissionTab(role: { isPrivileged: boolean; loading: boolean }, ready: boolean): UseMissionTabResult {
  const { profile } = useAuth()
  const { key } = useLocation()
  const [params, setParams] = useSearchParams()
  const askedTab = parseMissionTab(params.get('tab'))
  const assessmentId = params.get('assessment')
  const isRoleKnown = ready && !role.loading
  const forbidden = isRoleKnown && !role.isPrivileged && AUDITOR_FORBIDDEN_TABS.has(askedTab)
  // Réponse du client : l'écran dépend de l'avancement du contrôle, relu une seule fois à l'arrivée.
  const choosing = askedTab === 'client_review' && Boolean(assessmentId)

  useEffect(() => {
    if (!choosing || !isRoleKnown || !assessmentId) return
    const ac = new AbortController()
    void (async (): Promise<void> => {
      const { data, error } = await supabase.from('control_assessments').select('auditor_id, status')
        .eq('id', assessmentId).abortSignal(ac.signal).maybeSingle()
      if (ac.signal.aborted) return
      if (error) console.error('useMissionTab:', error.message)
      const tab = clientResponseTab((data ?? undefined) as TargetAssessment | undefined, profile?.id, role.isPrivileged)
      setParams(tab === 'fieldwork' ? { tab, assessment: assessmentId } : { tab, observation: assessmentId }, { replace: true })
    })()
    return () => ac.abort()
  }, [choosing, isRoleKnown, assessmentId, profile?.id, role.isPrivileged, setParams])

  return {
    activeTab: forbidden ? 'overview' : askedTab,
    setActiveTab: useCallback((tab) => { if (tab !== askedTab) setParams({ tab }) }, [askedTab, setParams]),
    assessmentId,
    observedId: params.get('observation'),
    openAssessment: useCallback((assessment) => setParams({ tab: 'fieldwork', assessment }), [setParams]),
    visitKey: assessmentId ? key : 'travaux',
    choosing,
  }
}
