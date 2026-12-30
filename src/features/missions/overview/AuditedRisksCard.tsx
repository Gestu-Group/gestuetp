import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { plural } from '../../../lib/plural'
import { CARD, CARD_TITLE, TEXT_LINK } from '../frame/frameStyles'

interface AuditedRisksCardProps {
  missionId: string
  onOpen: () => void
}

/** Registre de risque de l'organisation auditée, en lecture. */
export function AuditedRisksCard({ missionId, onOpen }: AuditedRisksCardProps): JSX.Element | null {
  const [count, setCount] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const ac = new AbortController()
    void (async (): Promise<void> => {
      const { data, error } = await supabase.rpc('get_audited_org_risks', { p_mission_id: missionId }).abortSignal(ac.signal)
      if (ac.signal.aborted) return
      if (error) console.error('AuditedRisksCard:', error.message)
      setFailed(Boolean(error))
      setCount(Array.isArray(data) ? data.length : 0)
    })()
    return () => ac.abort()
  }, [missionId])

  if (count === null) return null
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>Risques de l&rsquo;organisation auditée</h2>
      <p className="mt-2 text-[13px] text-gray-700">
        {failed ? 'Le registre ne se charge pas. Réessayez dans un instant.' : count === 0 ? 'Son registre ne contient aucun risque.' : `${plural(count, 'risque', 'risques')} dans son registre.`}
      </p>
      {count > 0 && <button type="button" className={`${TEXT_LINK} mt-2`} onClick={onOpen}>Consulter le registre</button>}
    </section>
  )
}
