import { useState } from 'react'
import { Modal } from '../../../../components/ui/Modal'
import { InterviewNotes, type CRPreview, type InterviewNotesProps } from './InterviewNotes'

/** Notes et compte rendu d'un entretien, sans modification : mission clôturée. */
export function InterviewNotesDialog({ onClose, ...notes }: Omit<InterviewNotesProps, 'value' | 'onChange' | 'preview' | 'onPreview'> & { onClose: () => void }): JSX.Element {
  const [preview, setPreview] = useState<CRPreview | null>(null)
  return (
    <Modal open onClose={() => (preview ? setPreview(null) : onClose())} title={notes.interview.title}>
      <InterviewNotes {...notes} value={notes.interview.notes ?? ''} preview={preview} onPreview={setPreview} />
    </Modal>
  )
}
