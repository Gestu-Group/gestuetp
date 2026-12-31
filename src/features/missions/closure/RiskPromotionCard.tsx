import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import { plural } from '../../../lib/plural'
import { CARD, CARD_TITLE } from '../frame/frameStyles'

/** Constats de la mission à inscrire au registre de risque de l'entité auditée. */
export function RiskPromotionCard({ missionId }: { missionId: string }): JSX.Element | null {
  const toast = useToast()
  const [count, setCount] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    const ac = new AbortController()
    void (async (): Promise<void> => {
      const { count: found, error } = await supabase.from('assessment_findings')
        .select('id, assessment:control_assessments!inner(mission_id)', { count: 'exact', head: true })
        .eq('assessment.mission_id', missionId).neq('classification', 'strength').is('promoted_at', null).abortSignal(ac.signal)
      if (ac.signal.aborted) return
      if (error) console.error('RiskPromotionCard:', error.message)
      setCount(error ? null : found)
    })()
    return () => ac.abort()
  }, [missionId, refreshKey])

  if (count === null) return null
  const promote = async (): Promise<void> => {
    setBusy(true)
    const { data, error } = await supabase.rpc('promote_findings_bulk', { p_mission_id: missionId })
    setBusy(false)
    if (error) { toast.error('Les constats n’ont pas été inscrits au registre', error); return }
    toast.success(plural(Number(data ?? 0), 'constat inscrit au registre', 'constats inscrits au registre'))
    setRefreshKey((k) => k + 1)
  }
  return (
    <section className={`${CARD} space-y-3`}>
      <h2 className={CARD_TITLE}>Registre de risque</h2>
      <p className="text-[13px] text-gray-700">{count === 0 ? 'Tous les constats concernés sont au registre.' : `${plural(count, 'constat peut', 'constats peuvent')} être ${count > 1 ? 'inscrits' : 'inscrit'} au registre de l’entité auditée.`}</p>
      {count > 0 && <button type="button" disabled={busy} onClick={() => void promote()} className={`${SECONDARY_BUTTON} min-h-11`}>{busy ? 'Inscription...' : 'Inscrire au registre'}</button>}
    </section>
  )
}
