import { useCallback, useState } from 'react'
import { supabase } from '../../../lib/supabase'

export type AnswerValue = string | string[]

interface SaveAnswer {
  saving: boolean
  saveError: string | null
  /** null : le client ne sait pas répondre. Renvoie true si la réponse est enregistrée. */
  save: (questionCode: string, value: AnswerValue | null) => Promise<boolean>
}

/** Enregistre une réponse du client, ou la met à jour s'il avait déjà répondu à la question. */
export function useSaveAnswer(instanceId: string, userId: string | null): SaveAnswer {
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const save = useCallback(async (questionCode: string, value: AnswerValue | null): Promise<boolean> => {
    if (!instanceId || !userId) return false
    setSaving(true)
    setSaveError(null)
    const { error } = await supabase.from('questionnaire_responses').upsert({
      instance_id: instanceId,
      question_code: questionCode,
      response: { value },
      skip_reason: value === null ? 'unknown' : null,
      responded_by: userId,
    }, { onConflict: 'instance_id,question_code' })
    setSaving(false)
    if (error) {
      console.error('[useSaveAnswer]', error.message)
      setSaveError('Erreur lors de l’enregistrement de votre réponse. Réessayez.')
      return false
    }
    return true
  }, [instanceId, userId])

  return { saving, saveError, save }
}
