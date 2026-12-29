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
}

/** Une seule lecture pour l'onglet « Échanges », ses rubriques et leurs compteurs. */
export function useClientExchanges(missionId: string | undefined, missionStatus: string | undefined, userId: string | null): ClientExchangesApi {
  const documents = useRequestedDocuments(missionId)
  const questionnaire = useClientQuestionnaire(missionId, userId)
  const interviews = useClientInterviews(missionId)
  const open = missionStatus !== undefined && missionStatus !== 'closure'
  const answersOpen = missionStatus !== undefined && canAnswerQuestionnaire(missionStatus)

  const counts: ClientExchangesApi['counts'] = {
    documents: documents.error ? undefined : open ? documents.groups.toProvide.length : 0,
    questionnaire: questionnaire.error ? undefined : answersOpen ? questionnaire.remaining : 0,
    entretiens: interviews.error ? undefined : upcomingInterviews(interviews.interviews).length,
  }
  return { documents, questionnaire, interviews, counts, toDo: (counts.documents ?? 0) + (counts.questionnaire ?? 0) }
}
