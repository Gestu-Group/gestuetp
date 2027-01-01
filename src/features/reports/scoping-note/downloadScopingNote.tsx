import { pdf } from '@react-pdf/renderer'
import { ScopingNoteDocument, type ScopingNoteDocumentProps } from './ScopingNoteDocument'

/** Télécharge la note en PDF. À charger à la demande : react-pdf reste hors du premier chargement. */
export async function downloadScopingNote(note: ScopingNoteDocumentProps): Promise<void> {
  const blob = await pdf(<ScopingNoteDocument {...note} />).toBlob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `Note_cadrage_${note.content.client.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 40)}${note.agreement ? `_v${note.agreement.version}` : '_apercu'}.pdf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
