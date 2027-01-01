import { useState } from 'react'
import { useToast } from '../../../hooks/useToast'
import { loadAuditReportData } from '../../reports/loadAuditReportData'
import { reportFailure } from '../../reports/reportFailure'
import type { MissionDetail } from '../useMissionDetail'

/** Télécharge le projet de rapport, tel qu'il serait remis aujourd'hui. */
export function useDraftReport(): { previewing: boolean; preview: (mission: MissionDetail) => Promise<void> } {
  const toast = useToast()
  const [previewing, setPreviewing] = useState(false)
  const preview = async (mission: MissionDetail): Promise<void> => {
    setPreviewing(true)
    try {
      // Le moteur PDF ne se charge qu'ici.
      const loaded = import('../../reports/runAuditReportPdfInWorker')
      loaded.catch(() => undefined) // l'échec est traité plus bas, à la mise en page
      const data = await loadAuditReportData(mission).catch((err: unknown) => { throw reportFailure('read', err) })
      await loaded.then(({ runAuditReportPdfInWorker }) => runAuditReportPdfInWorker(data)).catch((err: unknown) => { throw reportFailure('build', err) })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Le rapport n’a pas pu être préparé. Réessayez dans un instant.')
    } finally {
      setPreviewing(false)
    }
  }
  return { previewing, preview }
}
