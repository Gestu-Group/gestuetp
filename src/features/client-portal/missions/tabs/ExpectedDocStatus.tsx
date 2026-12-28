import { AlertCircle, Check } from 'lucide-react'
import { dayLabel, isPast } from '../../../missions/evidenceStatus'
import type { EvidenceDeclineReason } from '../../../../types/database.types'
import type { ExpectedDocument } from '../../smart-interview/useClientExpectedDocuments'

const REASONS: Record<EvidenceDeclineReason, string> = {
  inexistant: 'inexistant', non_applicable: 'non applicable', confidentialite: 'confidentialité',
}

/** Où en est un document demandé : fichier reçu, échéance, message de l'équipe ou décision. */
export function ExpectedDocStatus({ doc }: { doc: ExpectedDocument }): JSX.Element {
  const late = isPast(doc.dueDate)
  return (
    <div className="mt-1.5 space-y-1 text-[12px]">
      {doc.status === 'reissued' && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-amber-900">
          <p className="font-semibold">L&apos;équipe d&apos;audit attend un autre envoi</p>
          {doc.auditorResponse && <p className="mt-0.5 whitespace-pre-wrap break-words">{doc.auditorResponse}</p>}
        </div>
      )}
      {doc.uploadedFileName && (
        <p className="text-green-700 font-medium flex items-start gap-1 break-all">
          <Check size={13} className="shrink-0 mt-0.5" aria-hidden="true" />
          {doc.status === 'reissued' ? 'Dernier envoi : ' : 'Envoyé : '}{doc.uploadedFileName}
        </p>
      )}
      {doc.dueDate && (
        <p className={late ? 'text-red-700 font-semibold' : 'text-gray-600'}>
          {late ? 'En retard, à envoyer avant le ' : 'À envoyer avant le '}{dayLabel(doc.dueDate)}
        </p>
      )}
      {doc.status === 'declined_by_client' && (
        <p className="text-amber-800">
          <span className="font-semibold">Déclaré indisponible</span>{doc.declineReason && `, ${REASONS[doc.declineReason]}`}. L&apos;équipe d&apos;audit doit se prononcer.
        </p>
      )}
      {doc.status === 'accepted' && <p className="text-blue-700 font-medium">Déclaration acceptée par l&apos;équipe d&apos;audit</p>}
      {doc.status === 'escalated_to_finding' && (
        <p className="text-red-700 font-medium flex items-center gap-1"><AlertCircle size={13} aria-hidden="true" /> Un constat a été ouvert par l&apos;équipe d&apos;audit</p>
      )}
    </div>
  )
}
