import { ShieldAlert } from 'lucide-react'
import { exclusionLabel, type ExcludedDocument } from '../../aiSkip'

/** Prévient l'auditeur que l'analyse IA n'a pas tenu compte de certains documents, et pourquoi. */
export function ExcludedDocumentsNotice({ documents }: { documents: ExcludedDocument[] }): JSX.Element | null {
  if (documents.length === 0) return null
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
      <ShieldAlert size={14} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="font-semibold">
          {documents.length > 1 ? `${documents.length} documents non transmis à l'IA` : "1 document non transmis à l'IA"}
        </p>
        <ul className="mt-0.5 space-y-0.5">
          {documents.map((d, i) => (
            <li key={`${d.file_name}-${i}`} className="break-words">
              <span className="font-medium">{d.file_name}</span> : {exclusionLabel(d.reason)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
