import { useMemo, useState } from 'react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { LoadingSpinner } from '../../../../components/ui/LoadingSpinner'
import { useToast } from '../../../../hooks/useToast'
import type { DomainWithControls } from '../../../frameworks/useFrameworkDetail'
import { isAwaited } from '../../evidenceStatus'
import { useEvidenceCatalog } from '../../useEvidenceCatalog'
import { useMissionEvidenceOverrides } from '../../useMissionEvidenceOverrides'
import type { UseMissionEvidenceRequestsResult } from '../../useMissionEvidenceRequests'
import { DeclinedEvidenceSection } from '../DeclinedEvidenceSection'
import { ReissueDocumentModal } from '../ReissueDocumentModal'
import { groupDocuments, requestedDocuments, type RequestedDocument } from './documentCatalog'
import { DocumentPicker } from './DocumentPicker'
import { RequestedDocuments } from './RequestedDocuments'

interface DocumentsPartProps {
  missionId: string
  /** Même lecture que le compteur de la liste des parties. */
  evidence: UseMissionEvidenceRequestsResult
  domains: DomainWithControls[]
  excluded: Set<string>
  received: number
  showPortal: boolean
  onRemind: () => Promise<void>
}

/** Partie « Documents » : ce qui est demandé d'abord, puis ce qu'on peut encore demander. */
export function DocumentsPart({ missionId, evidence, domains, excluded, received, showPortal, onRemind }: DocumentsPartProps): JSX.Element {
  const toast = useToast()
  const { evidenceByControl, loading, error } = useEvidenceCatalog(domains)
  const { requests, requestedIds, requestEvidence, requesting, refetch, respondToDecline, responding } = evidence
  const { isEssential, toggleOverride, saving } = useMissionEvidenceOverrides(missionId)
  const [reissuing, setReissuing] = useState<RequestedDocument | null>(null)
  const requested = useMemo(() => requestedDocuments(requests, groupDocuments(evidenceByControl)), [requests, evidenceByControl])
  const available = useMemo(
    () => groupDocuments(evidenceByControl.filter((e) => !excluded.has(e.control.id))).filter((d) => !d.ids.some((id) => requestedIds.has(id))),
    [evidenceByControl, excluded, requestedIds],
  )

  const toggleEssential = async (name: string, required: boolean): Promise<void> => {
    if (!(await toggleOverride(name, required))) toast.error('Le choix n’a pas été enregistré', { description: 'Seuls le chef de mission et l’associé décident des documents essentiels.' })
  }

  const request = async (ids: string[], days: number): Promise<boolean> => {
    const { ok, count } = await requestEvidence(missionId, ids, days)
    if (!ok) return false
    if (count === 0) toast.info('Rien de nouveau à demander', { description: 'Ces documents ont déjà été demandés.' })
    else toast.success(showPortal ? 'Demande envoyée au client' : 'Demande enregistrée')
    return true
  }

  const reissue = async (reason: string): Promise<string | null> => {
    // Un même document peut répondre à plusieurs demandes : toutes attendent la nouvelle version.
    for (const r of (reissuing?.requests ?? []).filter((x) => x.status === 'uploaded')) {
      const { ok, error: refusal } = await respondToDecline({ evidence_request_id: r.id, action: 'reissue', response_text: reason })
      if (!ok) return refusal ?? 'Demande impossible. Réessayez dans un instant.'
    }
    toast.success('Autre version demandée au client')
    setReissuing(null)
    return null
  }

  if (loading) return <LoadingSpinner />
  if (error || evidence.error) return <ErrorAlert message={error ?? evidence.error ?? ''} />
  return (
    <div className="space-y-4">
      <DeclinedEvidenceSection requests={requests} respondToDecline={respondToDecline} responding={responding} refetch={refetch} />
      <RequestedDocuments documents={requested} received={received} total={requests.length} awaited={requests.some((r) => isAwaited(r.status))} showPortal={showPortal} onReissue={setReissuing} onRemind={onRemind} />
      {evidenceByControl.length === 0 ? <p className="rounded-xl border border-gray-300 bg-white p-5 text-[13px] text-gray-800">Ce référentiel ne propose aucun document à demander.</p> : (
        <DocumentPicker documents={available} isEssential={(d) => isEssential(d.name, d.isRequired)} onToggleEssential={(d) => void toggleEssential(d.name, d.isRequired)} savingEssential={saving} requesting={requesting} showPortal={showPortal} onRequest={request} />
      )}
      {reissuing && <ReissueDocumentModal documentName={reissuing.name} busy={responding} onClose={() => setReissuing(null)} onConfirm={reissue} />}
    </div>
  )
}
