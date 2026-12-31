import { Suspense, useState } from 'react'
import { lazyPart } from '../../../../lib/lazyLoad'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { useToast } from '../../../../hooks/useToast'
import type { ClientContact } from '../../../../types/database.types'
import type { CRData } from '../../../reports/interview-cr'
import { loadReportTemplateForMission } from '../../../reports/loadReportTemplate'
import { AREA, HINT, LABEL } from '../../scoping/formStyles'
import type { PlannedInterview } from '../usePlanningData'
import { generateCompteRendu } from './interviewHelpers'

const InterviewCRV2Modal = lazyPart(() => import('../../../reports/interview-cr-v2/InterviewCRV2Modal'))
export type CRPreview = CRData & { templateSections?: { key: string; visible: boolean; options?: Record<string, unknown> }[] | null; templateTexts?: Record<string, string> | null }

export interface InterviewNotesProps {
  interview: PlannedInterview
  contact: ClientContact | undefined
  auditorName: string
  missionName: string
  controlCodes: string[]
  value: string
  /** Absent en lecture seule. */
  onChange?: (notes: string) => void
  preview: CRPreview | null
  onPreview: (preview: CRPreview | null) => void
}

/** Notes prises pendant l'entretien, et le compte rendu qui en est tiré. */
export function InterviewNotes({ interview, contact, auditorName, missionName, controlCodes, value, onChange, preview, onPreview }: InterviewNotesProps): JSX.Element {
  const toast = useToast()
  const [opening, setOpening] = useState(false)
  const empty = !value.trim()

  const openReport = async (): Promise<void> => {
    setOpening(true)
    try {
      const tpl = await loadReportTemplateForMission(interview.mission_id, 'interview_cr')
      onPreview({ interview, contact, auditorName, missionName, rawNotes: value, controlCodes, templateSections: tpl?.sections ?? null, templateTexts: tpl?.texts ?? null })
    } catch (err: unknown) {
      console.error('InterviewNotes:', err instanceof Error ? err.message : err)
      toast.error('Le compte rendu ne s’ouvre pas. Réessayez dans un instant.')
    }
    setOpening(false)
  }

  return (
    <div>
      <label htmlFor="notes-entretien" className={LABEL}>Notes de l&rsquo;entretien</label>
      <p className={HINT}>Reprises dans chaque contrôle couvert. Le client ne les voit pas.</p>
      <textarea id="notes-entretien" rows={6} className={AREA} value={value} readOnly={!onChange} onChange={(e) => onChange?.(e.target.value)} />
      <div className="mt-2 flex flex-wrap gap-3">
        {onChange && <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={empty} onClick={() => onChange(generateCompteRendu(interview, contact, auditorName, value))}>Structurer en compte rendu</button>}
        <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={empty || opening} onClick={() => void openReport()}>{opening ? 'Ouverture...' : 'Voir le compte rendu en PDF'}</button>
      </div>
      {preview && <Suspense fallback={null}><InterviewCRV2Modal data={preview} onClose={() => onPreview(null)} /></Suspense>}
    </div>
  )
}
