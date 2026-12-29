import { dayLabel } from '../../../missions/evidenceStatus'
import { SECONDARY } from './exchangeSections'
import type { EvidenceDeclineReason } from '../../../../types/database.types'
import type { RequestedDocument } from './requestedDocuments'

const REASONS: Record<EvidenceDeclineReason, string> = {
  inexistant: "le document n'existe pas", non_applicable: 'la demande ne vous concerne pas', confidentialite: 'le document est confidentiel',
}

const OUTCOME: Partial<Record<RequestedDocument['status'], string>> = {
  accepted: "Accepté par l'équipe d'audit",
  escalated_to_finding: "L'équipe d'audit a ouvert un constat",
}

export function UnavailableRow({ doc, canCancel, busy, onCancel }: { doc: RequestedDocument; canCancel: boolean; busy: boolean; onCancel: () => void }): JSX.Element {
  return (
    <li className="px-4 py-4 flex flex-col lg:flex-row lg:items-start gap-3">
      <div className="flex-1 min-w-0 space-y-1 text-[13px] text-gray-600">
        <p className="text-[14.5px] font-semibold text-gray-900 break-words">{doc.name}</p>
        {doc.declineReason && <p>Motif : {REASONS[doc.declineReason]}.{doc.declineJustification ? ` ${doc.declineJustification}` : ''}</p>}
        <p className="break-words">
          {doc.declinedAt && `Indiqué le ${dayLabel(doc.declinedAt)}. `}
          <span className="font-semibold text-gray-900">{OUTCOME[doc.status] ?? "En attente de réponse de l'équipe d'audit"}</span>
        </p>
        {OUTCOME[doc.status] && doc.auditorResponse && <p className="whitespace-pre-wrap break-words">Message de l&apos;équipe : {doc.auditorResponse}</p>}
      </div>
      {canCancel && <button type="button" onClick={onCancel} disabled={busy} className={`${SECONDARY} self-start`}>J&apos;ai retrouvé le document</button>}
    </li>
  )
}
