import { Modal } from '../../../../components/ui/Modal'
import { InterviewNotes, type InterviewNotesProps } from './InterviewNotes'

/** Notes et compte rendu d'un entretien, sans modification : mission clôturée. */
export function InterviewNotesDialog({ onClose, ...notes }: Omit<InterviewNotesProps, 'value' | 'onChange'> & { onClose: () => void }): JSX.Element {
  return (
    <Modal open onClose={onClose} title={notes.interview.title}>
      <InterviewNotes {...notes} value={notes.interview.notes ?? ''} />
    </Modal>
  )
}
