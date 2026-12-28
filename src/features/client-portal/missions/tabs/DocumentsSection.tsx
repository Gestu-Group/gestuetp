import { Paperclip, Check, Sparkles, FileText, BarChart3 } from 'lucide-react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { ExpectedDocCard } from './ExpectedDocCard'
import { MAX_PROOF_FILES } from '../plan/actionProof'
import type { Document } from '../../../../types/database.types'
import type { ExpectedDocument } from '../../smart-interview/useClientExpectedDocuments'
import type { ClientEvidenceUploadApi } from './useClientEvidenceUpload'
import type { EvidenceDeclineApi } from './useEvidenceDeclineFlow'

interface Props {
  canContribute: boolean
  documents: Document[]
  expectedDocs: ExpectedDocument[]
  edLoading: boolean
  edError: boolean
  pendingCount: number
  uploadedCount: number
  declinedCount: number
  coveredControls: number
  totalControls: number
  /** Pré-remplissage IA actif (flag smart_interview_portal). Adapte le libellé d'incitation. */
  aiEnabled: boolean
  upload: ClientEvidenceUploadApi
  decline: EvidenceDeclineApi
}

/** Section « Documents » du portail client (extraite de ClientExchangesTab, CLAUDE.md §2). */
export function DocumentsSection({
  canContribute, documents, expectedDocs, edLoading, edError,
  pendingCount, uploadedCount, declinedCount, coveredControls, totalControls,
  aiEnabled, upload, decline,
}: Props): JSX.Element {
  return (
    <section>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <Paperclip size={15} className="shrink-0 text-forest-700" />
        <h3 className="text-sm font-bold">Documents</h3>
        {pendingCount > 0 && <span className="text-[12px] font-medium text-amber-800 bg-gold-50 px-2 py-0.5 rounded-full whitespace-nowrap">{pendingCount} en attente</span>}
        {uploadedCount > 0 && <span className="text-[12px] font-medium text-green-700 bg-green-50 px-2 py-0.5 rounded-full whitespace-nowrap">{uploadedCount} déposé{uploadedCount > 1 ? 's' : ''}</span>}
        {declinedCount > 0 && <span className="text-[12px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full whitespace-nowrap">{declinedCount} indisponible{declinedCount > 1 ? 's' : ''}</span>}
      </div>

      {/* Upload zone */}
      {canContribute && (
        <div
          className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors mb-3 ${upload.sending ? 'border-gray-300 bg-gray-50' : 'border-forest-300 bg-forest-50 hover:border-forest-500'}`}
          onClick={() => { if (!upload.sending) upload.chooseFiles(null) }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={upload.handleDrop}
        >
          {upload.sending && !upload.pendingDocName ? (
            <div className="flex items-center justify-center gap-2">
              <span className="w-4 h-4 border-2 border-forest-300 border-t-forest-700 rounded-full animate-spin" />
              <span className="text-xs text-forest-700 font-medium">Envoi en cours</span>
            </div>
          ) : (
            <>
              <p className="text-xs font-semibold text-forest-900">Glissez vos fichiers ici ou <span className="text-forest-700 underline">parcourez</span></p>
              <p className="text-[12px] text-gray-600 mt-1">PDF, Word, Excel, CSV, texte ou image. Jusqu&apos;à {MAX_PROOF_FILES} fichiers à la fois, 32 Mo au plus chacun.</p>
            </>
          )}
        </div>
      )}

      {/* AI banner */}
      {aiEnabled && documents.length > 0 && (
        <div className="flex items-center gap-2 p-2.5 bg-gold-50 border border-gold-200 rounded-lg mb-3">
          <Sparkles size={13} className="text-amber-800" />
          <p className="text-[12px] text-amber-800 flex-1"><b>Analyse IA active</b> : Les documents déposés pré-remplissent automatiquement votre questionnaire.</p>
        </div>
      )}

      {/* Expected documents */}
      {edLoading ? (
        <p className="text-xs text-gray-600 text-center py-4">Chargement...</p>
      ) : edError ? (
        <ErrorAlert message="Les documents demandés ne se chargent pas. Rechargez la page." />
      ) : expectedDocs.length > 0 ? (
        <>
          <p className="text-[12px] font-semibold uppercase tracking-wider text-gray-600 mb-1">Documents attendus par les auditeurs</p>
          <p className="text-[12px] text-gray-600 mb-3">Générés depuis les contrôles de cette mission.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-3">
            {expectedDocs.map((doc) => (
              <ExpectedDocCard
                key={doc.id}
                doc={doc}
                canContribute={canContribute}
                hasDocuments={documents.length > 0}
                upload={upload}
                declineSubmitting={decline.declineSubmitting}
                onDecline={(d) => { decline.setDeclineError(null); decline.setDecliningDoc(d) }}
                onCancelDecline={decline.handleCancelDecline}
              />
            ))}
          </div>
          <div className="flex items-center gap-2 p-2.5 bg-forest-50 border border-forest-100 rounded-lg">
            <BarChart3 size={13} className="text-forest-700" />
            <p className="text-[12px] text-forest-700">
              <b>{expectedDocs.length} documents</b> couvrent <b>{coveredControls}/{totalControls} contrôles</b>.
              {pendingCount > 0 && (aiEnabled
                ? ` Déposez les ${pendingCount} restants pour optimiser l’analyse IA.`
                : ` Déposez les ${pendingCount} restants pour compléter votre dossier de preuves.`)}
            </p>
          </div>
        </>
      ) : documents.length > 0 ? (
        <div className="space-y-1.5">
          {documents.map((doc) => (
            <div key={doc.id} className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-forest-50 border border-forest-200">
              <FileText size={15} className="text-forest-700" />
              <p className="text-xs font-medium text-gray-900 truncate flex-1">{doc.file_name}</p>
              <span className="text-[12px] text-green-700 font-medium inline-flex items-center gap-0.5"><Check size={10} /> Déposé</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl p-5 text-center">
          <p className="text-xs text-gray-600">Aucun document demandé pour cette mission.</p>
        </div>
      )}
    </section>
  )
}
