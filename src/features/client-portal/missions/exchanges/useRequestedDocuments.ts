import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import { groupDocuments, type DocumentGroups, type FileRow, type RequestRow } from './requestedDocuments'

export interface RequestedDocumentsApi {
  groups: DocumentGroups
  files: FileRow[]
  /** Au moins une lecture a réussi : l'écran reste en place si la suivante échoue. */
  loaded: boolean
  error: boolean
  refetch: () => void
}

/** Documents demandés par l'équipe et fichiers du dossier. Le client ne voit jamais le catalogue complet. */
export function useRequestedDocuments(missionId: string | undefined): RequestedDocumentsApi {
  const [state, setState] = useState<{ rows: RequestRow[]; files: FileRow[]; loaded: boolean; error: boolean }>({ rows: [], files: [], loaded: false, error: false })
  const [refreshKey, setRefreshKey] = useState(0)
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])

  useEffect(() => {
    if (!missionId) return
    const ac = new AbortController()
    const load = async (): Promise<void> => {
      setState((s) => ({ ...s, error: false }))
      const [requests, documents] = await Promise.all([
        supabase.from('mission_evidence_requests')
          .select('id, status, due_date, decline_reason, decline_justification, declined_at, auditor_response, auditor_decided_at, evidence_catalog(name, description, is_required, control_id, evidence_item_id)')
          .eq('mission_id', missionId).abortSignal(ac.signal),
        supabase.from('documents')
          .select('id, file_name, file_path, description, evidence_item_id, evidence_request_id, created_at')
          .eq('mission_id', missionId).order('created_at', { ascending: false }).abortSignal(ac.signal),
      ])
      if (ac.signal.aborted) return
      const failure = requests.error ?? documents.error
      if (failure) throw new Error(failure.message)
      // Relation imbriquée non typée : forme fixée par le select ci-dessus.
      setState({ rows: (requests.data ?? []) as unknown as RequestRow[], files: (documents.data ?? []) as unknown as FileRow[], loaded: true, error: false })
    }
    load().catch((err: unknown) => {
      if (ac.signal.aborted) return
      console.error('useRequestedDocuments:', err instanceof Error ? err.message : err)
      setState((s) => ({ ...s, error: true }))
    })
    return () => ac.abort()
  }, [missionId, refreshKey])

  const groups = useMemo(() => groupDocuments(state.rows, state.files, missionId ?? ''), [state.rows, state.files, missionId])
  return { groups, files: state.files, loaded: state.loaded, error: state.error, refetch }
}
