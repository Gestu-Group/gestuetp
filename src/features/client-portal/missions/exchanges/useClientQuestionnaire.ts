import { useCallback, useMemo, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import { useMissionQuestionnaire } from '../../../missions/useMissionQuestionnaire'
import { askedQuestions, isAnswered, readAnswers, type Answer, type AnswerValue } from './questionnaireAnswers'
import type { Question } from '../../../../types/database.types'

export interface ClientQuestionnaireApi {
  exists: boolean
  questions: Question[]
  answers: Map<string, Answer>
  /** Questions encore sans réponse. */
  remaining: number
  dueDate: string | null
  loading: boolean
  error: boolean
  refetch: () => void
  /** null : « Je ne sais pas ». Vrai si la réponse est enregistrée. */
  save: (code: string, value: AnswerValue | null) => Promise<boolean>
}

export function useClientQuestionnaire(missionId: string | undefined, userId: string | null): ClientQuestionnaireApi {
  const { instance, questions: all, responses, loading, error, refetch } = useMissionQuestionnaire(missionId)
  // Réponses enregistrées ici : l'écran avance sans tout relire, et une lecture partie avant ne les efface pas.
  const [saved, setSaved] = useState<Map<string, Answer>>(new Map())

  const answers = useMemo(() => new Map([...readAnswers(responses, userId), ...saved]), [responses, userId, saved])
  const questions = useMemo(() => askedQuestions(all, answers), [all, answers])
  const instanceId = instance?.id

  const save = useCallback(async (code: string, value: AnswerValue | null): Promise<boolean> => {
    if (!instanceId || !userId) return false
    const { error: failure } = await supabase.from('questionnaire_responses').upsert({
      instance_id: instanceId,
      question_code: code,
      response: { value },
      skip_reason: value === null ? 'unknown' : null,
      responded_by: userId,
      // Relue par cette personne : la réponse n'est plus une reprise automatique.
      is_prefilled: false,
      // Ces repères décrivaient l'ancienne réponse.
      evidence_type: null, source_documents: null, ai_confidence: null,
    }, { onConflict: 'instance_id,question_code' })
    if (failure) {
      console.error('useClientQuestionnaire:', failure.message)
      return false
    }
    setSaved((prev) => new Map(prev).set(code, { value, raw: value, mine: true, byTeam: false, prefilled: false }))
    return true
  }, [instanceId, userId])

  return {
    exists: instance !== null && all.length > 0, questions, answers, save, loading, refetch,
    remaining: questions.filter((q) => !isAnswered(answers.get(q.code))).length,
    dueDate: instance?.due_date ?? null, error: error !== null,
  }
}
