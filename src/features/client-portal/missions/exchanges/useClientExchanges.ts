import { useCallback } from 'react'
import { useClientInterviews, type ClientInterviewsApi } from './useClientInterviews'
import { useClientQuestionnaire, type ClientQuestionnaireApi } from './useClientQuestionnaire'
import { useRequestedDocuments, type RequestedDocumentsApi } from './useRequestedDocuments'
import { canAnswerQuestionnaire } from '../../../missions/evidenceStatus'
import { upcomingInterviews } from '../interviews'
import type { ExchangeSection } from './exchangeSections'

export interface ClientExchangesApi {
  documents: RequestedDocumentsApi
  questionnaire: ClientQuestionnaireApi
  interviews: ClientInterviewsApi
  /** Par rubrique ; absent tant que la lecture n'est pas faite ou si elle échoue, jamais un faux zéro. */
  counts: Partial<Record<ExchangeSection, number>>
  /** Ce que le client doit encore faire : documents à fournir et questions sans réponse. */
  toDo: number
  /** Une lecture a échoué : `toDo` est peut-être trop bas. */
  failed: boolean
  refetch: () => void
}

/** Une seule lecture pour l'onglet « Échanges », ses rubriques et leurs compteurs. */
export function useClientExchanges(missionId: string | undefined, missionStatus: string | undefined, userId: string | null): ClientExchangesApi {
  const documents = useRequestedDocuments(missionId)
  const questionnaire = useClientQuestionnaire(missionId, userId)
  const interviews = useClientInterviews(missionId)
  const open = missionStatus !== undefined && missionStatus !== 'closure'
  const answersOpen = missionStatus !== undefined && canAnswerQuestionnaire(missionStatus)

  const counts: ClientExchangesApi['counts'] = {
    documents: documents.error || !documents.loaded ? undefined : open ? documents.groups.toProvide.length : 0,
    questionnaire: questionnaire.error || (questionnaire.loading && !questionnaire.exists) ? undefined : answersOpen ? questionnaire.remaining : 0,
    entretiens: interviews.error ? undefined : upcomingInterviews(interviews.interviews).length,
  }
  const { refetch: readDocuments } = documents
  const { refetch: readQuestionnaire } = questionnaire
  const { refetch: readInterviews } = interviews
  const refetch = useCallback(() => { readDocuments(); readQuestionnaire(); readInterviews() }, [readDocuments, readQuestionnaire, readInterviews])
  return {
    documents, questionnaire, interviews, counts, refetch,
    toDo: (counts.documents ?? 0) + (counts.questionnaire ?? 0),
    failed: documents.error || questionnaire.error || interviews.error,
  }
}
