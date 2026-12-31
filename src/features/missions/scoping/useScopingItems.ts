import { useMemo } from 'react'
import type { MissionDetail } from '../useMissionDetail'
import type { MissionEvidenceRequest } from '../../../types/database.types'
import { useMissionQuestionnaire } from '../useMissionQuestionnaire'
import { useMissionActors } from './useMissionActors'
import { useScopingData } from './useScopingData'
import { useNoteAudience } from './useNoteAudience'
import { documentFacts, scopingChecklist, type ScopingItem } from './scopingChecklist'

interface ScopingFactsInput {
  mission: MissionDetail
  /** Lecture utile : mission au cadrage, chef de mission ou associé. */
  enabled: boolean
  controls: number
  excluded: number
  requests: MissionEvidenceRequest[]
}

/** Avancement réel du cadrage pour la vue d'ensemble. `items` est null pendant la lecture, ou si une partie ne se charge pas. */
export function useScopingItems({ mission, enabled, controls, excluded, requests }: ScopingFactsInput): { items: ScopingItem[] | null; loading: boolean } {
  const id = enabled ? mission.id : undefined
  const { risks, scope, notes, loading: risksLoading, error: risksError } = useScopingData(id)
  const { actors, loading: actorsLoading, error: actorsError } = useMissionActors(id)
  const { instance, answeredCount, totalCount, loading: questLoading, error: questError } = useMissionQuestionnaire(id)
  const loading = enabled && (risksLoading || actorsLoading || questLoading)
  const ready = enabled && !loading && !risksError && !actorsError && !questError
  const audience = useNoteAudience(mission)

  const items = useMemo(() => ready ? scopingChecklist(mission, {
    objectives: Boolean(scope?.objectives), notes, controls, excluded, actors: actors.length, risks: risks.length,
    questionnaire: { sent: instance !== null, answered: answeredCount, total: totalCount },
    documents: documentFacts(requests),
  }, audience) : null, [ready, mission, scope, notes, controls, excluded, actors, risks, instance, answeredCount, totalCount, requests, audience])
  return { items, loading }
}
