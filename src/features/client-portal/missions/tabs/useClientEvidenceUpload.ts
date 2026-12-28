import { useCallback, useRef, useState } from 'react'
import { useToast } from '../../../../hooks/useToast'
import { addProofFiles } from '../plan/actionProof'
import { callPortal, sendClientFiles } from '../sendClientFiles'
import type { ExpectedDocument } from '../../smart-interview/useClientExpectedDocuments'
import type { Document } from '../../../../types/database.types'

interface UseClientEvidenceUploadArgs {
  missionId: string
  documents: Document[]
  refetchDocs: () => void
  refetchExpected: () => void
}

export interface ClientEvidenceUploadApi {
  fileInputRef: React.RefObject<HTMLInputElement | null>
  sending: boolean
  /** Document attendu en cours d'envoi, null pour un dépôt libre. */
  pendingDocName: string | null
  linkingDocName: string | null
  setLinkingDocName: (name: string | null) => void
  availableForLinking: Document[]
  chooseFiles: (doc: ExpectedDocument | null) => void
  handleFileSelected: () => Promise<void>
  handleDrop: (e: React.DragEvent) => Promise<void>
  linkExistingDoc: (documentId: string, doc: ExpectedDocument) => Promise<void>
}

/** Demande à laquelle répond un dépôt : en priorité celle dont l'équipe attend une autre version. */
const requestId = (doc: ExpectedDocument | null): string | undefined => doc?.openRequestId ?? doc?.evidenceRequestIds[0]

/** Dépôt et liaison de documents par le client. Le serveur choisit l'emplacement et tient le suivi. */
export function useClientEvidenceUpload({ missionId, documents, refetchDocs, refetchExpected }: UseClientEvidenceUploadArgs): ClientEvidenceUploadApi {
  const toast = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [sending, setSending] = useState(false)
  const [target, setTarget] = useState<ExpectedDocument | null>(null)
  const [linkingDocName, setLinkingDocName] = useState<string | null>(null)

  const refresh = useCallback((): void => { refetchDocs(); refetchExpected() }, [refetchDocs, refetchExpected])

  const sendFiles = useCallback(async (selected: FileList | File[], doc: ExpectedDocument | null): Promise<void> => {
    const { files, refusals } = addProofFiles([], Array.from(selected))
    for (const refusal of refusals) toast.error(refusal)
    if (files.length === 0) return
    setSending(true)
    setTarget(doc)
    const failure = await sendClientFiles('submit-client-document', 'documents', { mission_id: missionId }, files, { evidence_request_id: requestId(doc) })
    setSending(false)
    setTarget(null)
    if (failure) { toast.error(failure); return }
    toast.success(files.length > 1 ? `${files.length} fichiers envoyés` : `« ${files[0].name} » envoyé`)
    refresh()
  }, [missionId, refresh, toast])

  const chooseFiles = useCallback((doc: ExpectedDocument | null): void => {
    setTarget(doc)
    if (!fileInputRef.current) return
    fileInputRef.current.value = ''
    fileInputRef.current.click()
  }, [])

  const handleFileSelected = useCallback(async (): Promise<void> => {
    const files = fileInputRef.current?.files
    if (files && files.length > 0) await sendFiles(files, target)
  }, [sendFiles, target])

  const handleDrop = useCallback(async (e: React.DragEvent): Promise<void> => {
    e.preventDefault()
    if (!sending && e.dataTransfer.files.length > 0) await sendFiles(e.dataTransfer.files, null)
  }, [sendFiles, sending])

  const linkExistingDoc = useCallback(async (documentId: string, doc: ExpectedDocument): Promise<void> => {
    setLinkingDocName(null)
    setTarget(doc)
    setSending(true)
    const { error } = await callPortal('submit-client-document', { step: 'link', mission_id: missionId, document_id: documentId, evidence_request_id: requestId(doc) })
    setSending(false)
    setTarget(null)
    if (error) { toast.error(error); return }
    toast.success(`Document lié à « ${doc.name} »`)
    refresh()
  }, [missionId, refresh, toast])

  return {
    fileInputRef, sending, linkingDocName, setLinkingDocName, chooseFiles, handleFileSelected, handleDrop, linkExistingDoc,
    pendingDocName: sending ? target?.name ?? null : null,
    // Documents du dossier pas encore liés à la demande ouverte.
    availableForLinking: documents.filter((d) => linkingDocName !== null && !d.description?.includes(`[EVIDENCE:${linkingDocName}]`)),
  }
}
