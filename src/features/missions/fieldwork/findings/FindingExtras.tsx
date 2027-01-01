import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { Document } from '../../../../types/database.types'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { longDate } from '../../frame/missionDates'
import { HINT, INPUT, LABEL } from '../../scoping/formStyles'
import type { InterviewNoteSnippet } from '../right-rail/useInterviewNotesForControl'
import type { AssessmentFinding, FindingPatch } from './useAssessmentFindings'

export interface ProofSources { documents: Document[]; interviews: InterviewNoteSnippet[] }

interface FindingExtrasProps {
  finding: AssessmentFinding
  proofs: ProofSources
  /** Absent : ce constat est déjà dans la bibliothèque, ou encore vide. */
  onSaveToLibrary?: () => Promise<boolean>
  onChange: (patch: FindingPatch) => void
}

/** Champs secondaires, repliés : la preuve du constat et la bibliothèque. */
export function FindingExtras({ finding, proofs, onSaveToLibrary, onChange }: FindingExtrasProps): JSX.Element {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const interviews = [...new Map(proofs.interviews.map((i) => [i.interview_id, i])).values()]
  const value = finding.document_id ? `d:${finding.document_id}` : finding.interview_id ? `i:${finding.interview_id}` : ''
  const known = value === '' || proofs.documents.some((d) => value === `d:${d.id}`) || interviews.some((i) => value === `i:${i.interview_id}`)
  return (
    <div className="border-t border-gray-200 pt-1">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between text-left text-[13px]">
        <span className="font-semibold text-gray-900">Preuve et bibliothèque</span>
        <span className="flex items-center gap-2 text-gray-700">{value ? 'Preuve jointe' : 'Facultatif'} <ChevronDown size={15} aria-hidden="true" className={open ? 'rotate-180' : ''} /></span>
      </button>
      {open && (
        <div className="space-y-4 pb-1 pt-1">
          <label className={LABEL}>Preuve de ce constat
            <select value={value} className={`${INPUT} font-normal`} onChange={(e) => {
              const [kind, id] = [e.target.value.slice(0, 1), e.target.value.slice(2)]
              onChange({ document_id: kind === 'd' ? id : null, interview_id: kind === 'i' ? id : null })
            }}>
              <option value="">Aucune preuve jointe</option>
              {!known && <option value={value}>Preuve jointe, absente de cette liste</option>}
              {proofs.documents.map((d) => <option key={d.id} value={`d:${d.id}`}>{d.file_name}</option>)}
              {interviews.map((i) => <option key={i.interview_id} value={`i:${i.interview_id}`}>Entretien du {longDate(i.interview_date)} : {i.interview_title}</option>)}
            </select>
          </label>
          {onSaveToLibrary && (
            <div>
              <button type="button" disabled={busy} className={SECONDARY_BUTTON} onClick={() => { setBusy(true); void onSaveToLibrary().finally(() => setBusy(false)) }}>Enregistrer dans la bibliothèque</button>
              <p className={`${HINT} mt-1.5`}>Pour vos prochaines missions. Retirez d’abord ce qui concerne ce client.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
