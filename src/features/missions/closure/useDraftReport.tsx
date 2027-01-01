import { Suspense, useState } from 'react'
import { lazyPart } from '../../../lib/lazyLoad'
import { useToast } from '../../../hooks/useToast'
import type { AuditReportData } from '../../reports/generateAuditReportPDF'
import { loadAuditReportData } from '../../reports/loadAuditReportData'
import { reportFailure } from '../../reports/reportFailure'
import type { MissionDetail } from '../useMissionDetail'

// Aperçu react-pdf chargé à la demande : hors du chargement initial.
const AuditReportV2Modal = lazyPart(() => import('../../reports/audit-report-v2/AuditReportV2Modal'))

/** Projet de rapport, tel qu'il serait remis aujourd'hui. `modal` est à placer dans la page. */
export function useDraftReport(): { previewing: boolean; preview: (mission: MissionDetail) => Promise<void>; modal: JSX.Element | null } {
  const toast = useToast()
  const [draft, setDraft] = useState<AuditReportData | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const preview = async (mission: MissionDetail): Promise<void> => {
    setPreviewing(true)
    try {
      setDraft(await loadAuditReportData(mission))
    } catch (err) {
      toast.error(reportFailure('read', err).message)
    } finally {
      setPreviewing(false)
    }
  }
  return { previewing, preview, modal: draft && <Suspense fallback={null}><AuditReportV2Modal data={draft} onClose={() => setDraft(null)} /></Suspense> }
}
