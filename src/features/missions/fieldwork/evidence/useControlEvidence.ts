import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import { DOCUMENT_RESPONSE_DAYS_DEFAULT } from '../../../../lib/constants'
import { invokeEdgeFunction } from '../../../../lib/invokeEdgeFunction'
import { useToast } from '../../../../hooks/useToast'
import type { AssessmentEvidenceRow, Document } from '../../../../types/database.types'
import { isAwaited } from '../../evidenceStatus'
import { useMissionDocuments } from '../../useMissionDocuments'
import { useCadrageDocumentsForControl, type CadrageDocument } from '../useCadrageDocumentsForControl'

export interface EvidenceItem extends AssessmentEvidenceRow { documents: Document[] }

export interface ControlEvidence {
  items: EvidenceItem[]
  /** Preuves attendues et absentes : elles demandent une explication à la soumission. */
  missing: EvidenceItem[]
  /** Documents du contrôle qui ne répondent à aucune preuve de la liste. */
  others: Document[]
  /** Documents reçus au cadrage, encore rattachés à aucune preuve. */
  fromScoping: CadrageDocument[]
  loading: boolean
  failed: boolean
  busy: boolean
  refetch: () => void
  upload: (file: File, item?: EvidenceItem) => Promise<void>
  remove: (doc: Document) => Promise<void>
  attachFromScoping: (documentId: string, item: EvidenceItem) => Promise<void>
  /** Met le contrôle de côté. Parmi les preuves voulues, celles jamais demandées le sont d'abord. */
  waitForClient: (wanted: EvidenceItem[]) => Promise<boolean>
}

const REFUSALS: Record<string, string> = {
  nothing: 'Aucun document n’est attendu du client pour ce contrôle.',
  closed: 'Ce contrôle n’est plus modifiable. Rechargez la page.',
}

/** Preuves d'un contrôle. La base décide de ce qui est attendu, comme au moment de soumettre. */
export function useControlEvidence(missionId: string, controlId: string, assessmentId: string): ControlEvidence {
  const toast = useToast()
  const own = useMissionDocuments(missionId, controlId)
  const scoping = useCadrageDocumentsForControl(missionId, controlId)
  const [items, setItems] = useState<EvidenceItem[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const { refetch: refetchOwn } = own
  const refetch = useCallback(() => { setRefreshKey((k) => k + 1); refetchOwn() }, [refetchOwn])

  useEffect(() => {
    const ac = new AbortController()
    void (async (): Promise<void> => {
      const { data, error } = await supabase.rpc('assessment_evidence', { p_assessments: [assessmentId] }).abortSignal(ac.signal)
      const rows = (data ?? []) as AssessmentEvidenceRow[]
      const ids = [...new Set(rows.flatMap((r) => r.document_ids ?? []))]
      const docs = error || ids.length === 0 ? null : await supabase.from('documents').select('*').in('id', ids).abortSignal(ac.signal)
      if (ac.signal.aborted) return
      const failure = error ?? docs?.error
      if (failure) console.error('useControlEvidence:', failure.message)
      setFailed(Boolean(failure))
      setLoading(false)
      if (failure) return
      const byId = new Map((docs?.data ?? []).map((d) => [d.id, d]))
      setItems(rows.map((r) => ({ ...r, document_ids: r.document_ids ?? [], documents: (r.document_ids ?? []).flatMap((id) => byId.get(id) ?? []) })))
    })()
    return () => ac.abort()
  }, [assessmentId, refreshKey])

  const upload = async (file: File, item?: EvidenceItem): Promise<void> => {
    if (await own.uploadDocument(file, item ? `[EVIDENCE:${item.name}]` : '', item?.evidence_item_id)) refetch()
  }
  const remove = async (doc: Document): Promise<void> => {
    if (await own.deleteDocument(doc.id, doc.file_path)) refetch()
  }
  const attachFromScoping = async (documentId: string, item: EvidenceItem): Promise<void> => {
    if (!item.evidence_item_id) return
    if (await scoping.attach(documentId, item.evidence_item_id)) { scoping.refetch(); refetch() } else toast.error('Le document n’a pas été rattaché. Réessayez dans un instant.')
  }

  const missing = items.filter((i) => i.expected && i.document_ids.length === 0)
  const waitForClient = async (wanted: EvidenceItem[]): Promise<boolean> => {
    setBusy(true)
    const toAsk = wanted.filter((i) => i.request_status === null).map((i) => i.evidence_catalog_id)
    if (toAsk.length > 0) {
      const asked = await invokeEdgeFunction('request-evidence', { mission_id: missionId, evidence_catalog_ids: toAsk, response_days: DOCUMENT_RESPONSE_DAYS_DEFAULT })
      if (!asked.ok) {
        setBusy(false)
        toast.error(asked.status && asked.error ? asked.error : 'La demande n’est pas partie. Réessayez dans un instant.')
        return false
      }
    }
    const { data, error } = await supabase.rpc('wait_for_client', { p_assessment: assessmentId })
    setBusy(false)
    refetch()
    if (error) console.error('wait_for_client:', error.message)
    if (error || data !== 'ok') {
      toast.error(REFUSALS[data ?? ''] ?? 'Le contrôle n’a pas été mis en attente. Réessayez dans un instant.')
      return false
    }
    toast.success(toAsk.length > 0 ? `${toAsk.length > 1 ? 'Documents demandés' : 'Document demandé'}, contrôle mis en attente` : 'Contrôle mis en attente')
    return true
  }

  const listed = new Set(items.flatMap((i) => i.document_ids))
  return {
    items, missing, others: own.documents.filter((d) => !listed.has(d.id)), fromScoping: scoping.docs,
    loading, failed: failed || own.error !== null, busy: busy || own.uploading, refetch, upload, remove, attachFromScoping, waitForClient,
  }
}

/** Le client peut encore envoyer ce document, ou il ne lui a pas été demandé. */
export const canAwait = (i: EvidenceItem): boolean => i.document_ids.length === 0 && (i.request_status === null || isAwaited(i.request_status))
