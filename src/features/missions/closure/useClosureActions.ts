import { useCallback, useState } from 'react'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'
import { supabase } from '../../../lib/supabase'
import { loadAuditReportData } from '../../reports/loadAuditReportData'
import { reportFailure } from '../../reports/reportFailure'
import type { MissionDetail } from '../useMissionDetail'

export interface ClosureActions {
  /** Étape en cours, à afficher ; null au repos. */
  busy: string | null
  error: string | null
  clearError: () => void
  /** Vrai si l'action est enregistrée. */
  send: (action: 'request' | 'return' | 'close' | 'deliver_report', body?: Record<string, unknown>) => Promise<boolean>
  /** Fabrique le rapport final et l'enregistre, une seule fois. */
  saveReport: (mission: MissionDetail, deliver: boolean) => Promise<boolean>
}

const UNREACHABLE = 'Le service ne répond pas. Réessayez dans un instant.'

async function call<T>(missionId: string, action: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await invokeEdgeFunction<T>('close-mission', { mission_id: missionId, action, ...body })
  if (res.ok && res.data) return res.data
  console.error(`close-mission ${action}:`, res.error)
  throw new Error(res.status && res.error ? res.error : UNREACHABLE)
}

export function useClosureActions(missionId: string): ClosureActions {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const clearError = useCallback(() => setError(null), [])

  const run = useCallback(async (label: string, work: () => Promise<void>): Promise<boolean> => {
    setBusy(label)
    setError(null)
    try {
      await work()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : UNREACHABLE)
      return false
    } finally {
      setBusy(null)
    }
  }, [])

  const send = useCallback<ClosureActions['send']>((action, body) =>
    run(action === 'close' ? 'Clôture de la mission' : 'Envoi', async () => { await call(missionId, action, body) }), [missionId, run])

  const saveReport = useCallback<ClosureActions['saveReport']>((mission, deliver) => run('Préparation du rapport final', async () => {
    // Le moteur PDF ne se charge qu'ici.
    const loaded = import('../../reports/runAuditReportPdfInWorker')
    loaded.catch(() => undefined) // l'échec est traité plus bas, à la mise en page
    const data = await loadAuditReportData({ ...mission, status: 'closure' }).catch((err: unknown) => { throw reportFailure('read', err) })
    const { blob: file } = await loaded.then(({ buildAuditReportInWorker }) => buildAuditReportInWorker(data)).catch((err: unknown) => { throw reportFailure('build', err) })
    const { path, token } = await call<{ path: string; token: string }>(missionId, 'prepare_report')
    const { error: uploadError } = await supabase.storage.from('mission-reports').uploadToSignedUrl(path, token, file, { contentType: 'application/pdf' })
    if (uploadError) throw reportFailure('upload', uploadError)
    await call(missionId, 'save_report', { path, deliver })
  }), [missionId, run])

  return { busy, error, clearError, send, saveReport }
}
