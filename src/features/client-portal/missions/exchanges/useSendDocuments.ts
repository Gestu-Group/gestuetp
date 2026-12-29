import { useCallback, useState } from 'react'
import { callPortal, sendClientFiles } from '../sendClientFiles'

interface SendDocuments {
  /** Demande en cours d'envoi ; '' pour un document sans demande, null au repos. */
  sendingTo: string | null
  /** Rend un message en cas d'échec. */
  send: (files: File[], requestId: string | null) => Promise<string | null>
  link: (documentId: string, requestId: string) => Promise<string | null>
}

/** Dépôt d'un document. Le serveur choisit l'emplacement et la base tient le suivi de la demande. */
export function useSendDocuments(missionId: string): SendDocuments {
  const [sendingTo, setSendingTo] = useState<string | null>(null)

  const run = useCallback(async (target: string, work: () => Promise<string | null>): Promise<string | null> => {
    setSendingTo(target)
    try { return await work() } catch (err) {
      console.error('useSendDocuments:', err instanceof Error ? err.message : err)
      return "L'envoi a été interrompu. Vérifiez votre connexion, puis réessayez."
    } finally { setSendingTo(null) }
  }, [])

  const send = useCallback((files: File[], requestId: string | null) => run(requestId ?? '', () =>
    sendClientFiles('submit-client-document', 'documents', { mission_id: missionId }, files, { evidence_request_id: requestId ?? undefined })), [missionId, run])

  const link = useCallback((documentId: string, requestId: string) => run(requestId, async () =>
    (await callPortal('submit-client-document', { step: 'link', mission_id: missionId, document_id: documentId, evidence_request_id: requestId })).error), [missionId, run])

  return { sendingTo, send, link }
}
