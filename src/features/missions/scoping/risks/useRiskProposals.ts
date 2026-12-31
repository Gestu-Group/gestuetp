import { useCallback, useState } from 'react'
import { useToast } from '../../../../hooks/useToast'
import { invokeEdgeFunction } from '../../../../lib/invokeEdgeFunction'
import type { RiskLevel } from '../../../../types/database.types'
import { isAiSkip } from '../../aiSkip'
import type { RiskDraft } from '../useScopingActions'

interface SmartRisk { title: string; risk_level: RiskLevel; description: string; source: string; control_ids?: string[] }

export interface RiskProposalsApi {
  proposals: RiskDraft[]
  loading: boolean
  /** L'analyse n'a pas eu lieu : budget, consentement ou réglage. */
  skipped: string | null
  propose: () => Promise<void>
  clearSkipped: () => void
  dismiss: (proposal: RiskDraft) => void
}

export function useRiskProposals(missionId: string): RiskProposalsApi {
  const toast = useToast()
  const [proposals, setProposals] = useState<RiskDraft[]>([])
  const [loading, setLoading] = useState(false)
  const [skipped, setSkipped] = useState<string | null>(null)

  const propose = useCallback(async (): Promise<void> => {
    setLoading(true)
    setSkipped(null)
    const res = await invokeEdgeFunction<{ risks?: SmartRisk[]; skipped_reason?: string }>('smart-risks', { mission_id: missionId })
    setLoading(false)
    if (!res.ok) { toast.error(res.status && res.error ? res.error : 'Aucune proposition pour le moment. Réessayez dans un instant.'); return }
    if (isAiSkip(res.data?.skipped_reason)) { setSkipped(res.data.skipped_reason); return }
    const found = (res.data?.risks ?? []).map((r) => ({ id: null, title: r.title, level: r.risk_level, description: r.description, source: r.source ? `Questionnaire, ${r.source}` : 'Questionnaire', controlIds: r.control_ids ?? [] }))
    if (found.length === 0) toast.info('Aucun nouveau risque à proposer')
    setProposals(found)
  }, [missionId, toast])

  const clearSkipped = useCallback(() => setSkipped(null), [])
  const dismiss = useCallback((gone: RiskDraft) => setProposals((list) => list.filter((p) => p.title !== gone.title)), [])
  return { proposals, loading, skipped, propose, clearSkipped, dismiss }
}
