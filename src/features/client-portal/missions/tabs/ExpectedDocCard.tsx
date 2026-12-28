import { FileText, Link2, Paperclip, RotateCw, XCircle } from 'lucide-react'
import { isAwaited } from '../../../missions/evidenceStatus'
import { ExpectedDocStatus } from './ExpectedDocStatus'
import { LinkDocDropdown } from './LinkDocDropdown'
import type { EvidenceRequestStatus } from '../../../../types/database.types'
import type { ExpectedDocument } from '../../smart-interview/useClientExpectedDocuments'
import type { ClientEvidenceUploadApi } from './useClientEvidenceUpload'

interface Props {
  doc: ExpectedDocument
  canContribute: boolean
  hasDocuments: boolean
  upload: ClientEvidenceUploadApi
  declineSubmitting: boolean
  onDecline: (doc: ExpectedDocument) => void
  onCancelDecline: (doc: ExpectedDocument) => void
}

const CARD: Record<EvidenceRequestStatus, string> = {
  pending: 'bg-white border-gray-200', reissued: 'bg-white border-amber-300', uploaded: 'bg-forest-50 border-forest-300',
  declined_by_client: 'bg-amber-50/40 border-amber-200', accepted: 'bg-blue-50/40 border-blue-200', escalated_to_finding: 'bg-red-50/40 border-red-200',
}
const BUTTON = 'min-h-[32px] px-3 py-1.5 border rounded-md text-[12px] font-medium transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1.5'

/** Carte d'un document demandé par l'équipe d'audit. */
export function ExpectedDocCard({ doc, canContribute, hasDocuments, upload, declineSubmitting, onDecline, onCancelDecline }: Props): JSX.Element {
  const { sending, pendingDocName, linkingDocName, setLinkingDocName, availableForLinking, chooseFiles, linkExistingDoc } = upload
  const awaited = isAwaited(doc.status)
  const busy = sending || declineSubmitting

  return (
    <div className={`p-3 border rounded-lg ${CARD[doc.status]}`}>
      <div className="flex items-start gap-2.5">
        <FileText size={16} className="mt-0.5 shrink-0 text-forest-700" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold text-gray-900 break-words">{doc.name}</p>
          {doc.description && <p className="text-[12px] text-gray-600 mt-0.5">{doc.description}</p>}
          <div className="flex gap-1 flex-wrap mt-1.5">
            {doc.controlCodes.slice(0, 4).map((code) => (
              <span key={code} className="font-mono text-[11px] font-semibold bg-forest-50 text-forest-700 px-1.5 py-0.5 rounded">{code}</span>
            ))}
            {doc.controlCodes.length > 4 && <span className="text-[11px] text-gray-600">+{doc.controlCodes.length - 4}</span>}
          </div>
          <ExpectedDocStatus doc={doc} />
        </div>
      </div>
      {canContribute && (
        <div className="flex flex-wrap gap-2 mt-2.5 pl-[26px]">
          {(awaited || doc.status === 'uploaded') && (
            <button type="button" onClick={() => chooseFiles(doc)} disabled={busy}
              className={`${BUTTON} ${awaited ? 'border-forest-700 bg-forest-700 text-white hover:bg-forest-900' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}>
              <Paperclip size={13} aria-hidden="true" />
              {pendingDocName === doc.name ? 'Envoi en cours' : doc.status === 'reissued' ? 'Envoyer un autre fichier' : awaited ? 'Déposer' : 'Ajouter un fichier'}
            </button>
          )}
          {awaited && hasDocuments && (
            <button type="button" onClick={() => setLinkingDocName(linkingDocName === doc.name ? null : doc.name)} disabled={busy}
              aria-expanded={linkingDocName === doc.name} className={`${BUTTON} border-gray-300 text-gray-700 hover:bg-gray-50`}>
              <Link2 size={13} aria-hidden="true" /> Lier
            </button>
          )}
          {awaited && doc.awaitedIds.length > 0 && (
            <button type="button" onClick={() => onDecline(doc)} disabled={busy} className={`${BUTTON} border-amber-300 text-amber-800 hover:bg-amber-50`}>
              <XCircle size={13} aria-hidden="true" /> Indisponible
            </button>
          )}
          {doc.status === 'declined_by_client' && (
            <button type="button" onClick={() => onCancelDecline(doc)} disabled={busy} className={`${BUTTON} border-amber-300 text-amber-800 hover:bg-amber-50`}>
              <RotateCw size={13} aria-hidden="true" /> Annuler la déclaration
            </button>
          )}
        </div>
      )}
      {linkingDocName === doc.name && (
        <LinkDocDropdown available={availableForLinking} onLink={(id) => void linkExistingDoc(id, doc)} onClose={() => setLinkingDocName(null)} />
      )}
    </div>
  )
}
