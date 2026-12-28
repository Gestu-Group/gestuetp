import { FileText, ArrowRight } from 'lucide-react'
import type { Document } from '../../../../types/database.types'

interface Props {
  available: Document[]
  onLink: (documentId: string) => void
  onClose: () => void
}

/** Choix d'un document déjà au dossier, pour répondre à une demande. */
export function LinkDocDropdown({ available, onLink, onClose }: Props): JSX.Element {
  return (
    <div className="mt-1 p-3 bg-gray-50 border border-gray-200 rounded-lg">
      <p className="text-[12px] font-semibold text-gray-700 mb-2">
        {available.length > 0 ? 'Choisissez un document déjà envoyé' : 'Aucun autre document au dossier.'}
      </p>
      <div className="space-y-1">
        {available.map((d) => (
          <button key={d.id} type="button" onClick={() => onLink(d.id)}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left hover:bg-forest-50 transition-colors">
            <FileText size={14} aria-hidden="true" />
            <span className="text-[12px] text-gray-700 truncate flex-1">{d.file_name}</span>
            <span className="text-[12px] text-forest-700 font-medium shrink-0 inline-flex items-center gap-1">Lier <ArrowRight size={12} aria-hidden="true" /></span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onClose} className="mt-2 text-[12px] text-gray-600 hover:text-gray-900">Annuler</button>
    </div>
  )
}
