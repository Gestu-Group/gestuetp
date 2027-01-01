import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { AssessmentEvidenceGap } from '../../../types/database.types'
import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'
import { buildWorkItems, type WorkItem } from '../fieldwork/fieldworkModel'
import { useFieldworkSupport } from '../fieldwork/useFieldworkSupport'
import type { ControlAssignmentRow, MissionDetail } from '../useMissionDetail'
import { useReviewAssessments } from '../useReviewAssessments'
import type { ReviewEntry } from './reviewModel'

export interface ReviewData {
  /** Contrôles soumis au moins une fois. */
  entries: ReviewEntry[]
  /** Contrôles encore chez un auditeur, jamais soumis ou rouverts. */
  unsubmitted: WorkItem[]
  gaps: AssessmentEvidenceGap[]
  loading: boolean
  /** Première lecture impossible, ou actualisation en échec : l'écran n'est pas fiable. */
  error: string | null
  refetch: () => void
}

interface ReviewDataInput { mission: MissionDetail; domains: DomainWithControls[]; assignments: ControlAssignmentRow[]; excluded: Set<string>; userId: string | undefined }

/** Lecture commune de la relecture contrôle par contrôle et de la vue d'ensemble. */
export function useReviewData({ mission, domains, assignments, excluded, userId }: ReviewDataInput): ReviewData {
  const submitted = useReviewAssessments(mission.id)
  const support = useFieldworkSupport(mission.id, domains)
  const [gaps, setGaps] = useState<{ rows: AssessmentEvidenceGap[]; failed: boolean } | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    const ac = new AbortController()
    void supabase.from('assessment_evidence_gaps').select('*, assessment:control_assessments!inner(mission_id)').eq('assessment.mission_id', mission.id)
      .abortSignal(ac.signal).returns<AssessmentEvidenceGap[]>().then(({ data, error }) => {
        if (ac.signal.aborted) return
        if (error) console.error('useReviewData:', error.message)
        setGaps({ rows: data ?? [], failed: error !== null })
      })
    return () => ac.abort()
  }, [mission.id, refreshKey])

  const { refetch: refetchSubmitted, assessments } = submitted
  const { refetch: refetchSupport, risks, waiting } = support
  const refetch = useCallback(() => { refetchSubmitted(); refetchSupport(); setRefreshKey((k) => k + 1) }, [refetchSubmitted, refetchSupport])

  const items = useMemo(() => {
    const holders = new Map(assignments.map((a) => [a.control_id, { id: a.auditor_id, name: `${a.auditor.first_name} ${a.auditor.last_name}` }]))
    // L'auteur de l'évaluation, même si le contrôle a changé de main depuis.
    for (const a of assessments) if (a.auditor && a.auditor_id) holders.set(a.control_id, { id: a.auditor_id, name: `${a.auditor.first_name} ${a.auditor.last_name}` })
    const byControl = new Map(assessments.map((a) => [a.control_id, a]))
    return buildWorkItems({ domains, assessments, holders, risks, waiting, excluded, userId, seesAll: true })
      .map((item) => ({ item, assessment: byControl.get(item.controlId) }))
  }, [assessments, assignments, domains, excluded, risks, waiting, userId])

  return {
    entries: useMemo(() => items.flatMap(({ item, assessment }) => (assessment ? [{ item, assessment }] : [])), [items]),
    unsubmitted: useMemo(() => items.filter((i) => !i.assessment).map((i) => i.item), [items]),
    gaps: gaps?.rows ?? [],
    loading: submitted.loading || support.loading || gaps === null,
    error: submitted.error ?? (support.failed || gaps?.failed ? 'Les informations de relecture ne se chargent pas.' : null),
    refetch,
  }
}
