import { useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import type { AssessmentValidation, AssessmentVersion } from '../../../../types/database.types'
import { useValidationTimeline } from '../right-rail/useValidationTimeline'

export interface AssessmentHistory {
  /** Soumissions et décisions, de la plus ancienne à la plus récente. */
  events: AssessmentValidation[]
  /** Versions soumises, de la plus ancienne à la plus récente. */
  versions: AssessmentVersion[]
  nameOf: (userId: string | null) => string
  loading: boolean
  failed: boolean
}

/** Ce qui a été soumis, renvoyé et validé sur un contrôle. Interne à l'équipe d'audit. */
export function useAssessmentHistory(assessmentId: string): AssessmentHistory {
  const timeline = useValidationTimeline(assessmentId)
  const [state, setState] = useState<{ versions: AssessmentVersion[]; failed: boolean } | null>(null)

  useEffect(() => {
    const ac = new AbortController()
    void supabase.from('assessment_versions').select('*').eq('assessment_id', assessmentId).order('version')
      .abortSignal(ac.signal).returns<AssessmentVersion[]>().then(({ data, error }) => {
        if (ac.signal.aborted) return
        if (error) console.error('useAssessmentHistory:', error.message)
        setState({ versions: data ?? [], failed: error !== null })
      })
    return () => ac.abort()
  }, [assessmentId])

  return {
    events: timeline.validations,
    versions: state?.versions ?? [],
    nameOf: (id) => {
      const user = id ? timeline.validatorMap.get(id) : undefined
      return [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'Un membre de l’équipe'
    },
    loading: timeline.loading || state === null,
    failed: timeline.error !== null || Boolean(state?.failed),
  }
}
