import { FileText } from 'lucide-react'
import type { Document } from '../../../../types/database.types'
import { TEXT_LINK } from '../../frame/frameStyles'

/** Ouvre un document à côté du contrôle. `label` : nom de la preuve à laquelle il répond. */
export function DocumentLink({ doc, label, onOpen }: { doc: Document; label?: string; onOpen: (doc: Document) => void }): JSX.Element {
  return (
    <div className="flex gap-2">
      <FileText size={16} aria-hidden="true" className="mt-1 shrink-0 text-forest-700" />
      <div className="min-w-0">
        <button type="button" className={`${TEXT_LINK} text-left [overflow-wrap:anywhere]`} onClick={() => onOpen(doc)}>{label ?? doc.file_name}</button>
        {label && label !== doc.file_name && <p className="text-xs text-gray-600 [overflow-wrap:anywhere]">{doc.file_name}</p>}
      </div>
    </div>
  )
}
