import { useState } from 'react'
import { FileText } from 'lucide-react'
import { useToast } from '../../../../hooks/useToast'
import type { ScopingNoteContent } from '../../../../types/database.types'
import type { NoteAgreement } from '../../../reports/scoping-note/noteContent'
import { TEXT_LINK } from '../../frame/frameStyles'

interface PdfLinkProps {
  label: string
  load: () => Promise<{ content: ScopingNoteContent; agreement: NoteAgreement | null } | null>
}

/** Télécharge la note en PDF. Le moteur PDF n'est chargé qu'à la demande. */
export function PdfLink({ label, load }: PdfLinkProps): JSX.Element {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const open = async (): Promise<void> => {
    setBusy(true)
    try {
      const note = await load()
      if (!note) throw new Error('note illisible')
      const { downloadScopingNote } = await import('../../../reports/scoping-note/downloadScopingNote')
      await downloadScopingNote(note)
    } catch (err) {
      toast.error('Le PDF n’a pas pu être préparé. Réessayez dans un instant.', err)
    }
    setBusy(false)
  }
  return <button type="button" className={`${TEXT_LINK} min-h-10 gap-1.5 disabled:opacity-60`} disabled={busy} onClick={() => void open()}><FileText size={15} aria-hidden="true" /> {busy ? 'Préparation...' : label}</button>
}
