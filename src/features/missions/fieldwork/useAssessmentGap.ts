import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { AssessmentEvidenceGap } from '../../../types/database.types'

/** Explication donnée quand un contrôle est soumis sans une preuve attendue. */
export function useAssessmentGap(assessmentId: string): AssessmentEvidenceGap | null {
  const [gap, setGap] = useState<AssessmentEvidenceGap | null>(null)
  useEffect(() => {
    const ac = new AbortController()
    void supabase.from('assessment_evidence_gaps').select('*').eq('assessment_id', assessmentId).abortSignal(ac.signal).maybeSingle().then(({ data, error }) => {
      if (ac.signal.aborted) return
      if (error) console.error('useAssessmentGap:', error.message)
      setGap(data ?? null)
    })
    return () => ac.abort()
  }, [assessmentId])
  return gap
}
