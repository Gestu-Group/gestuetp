import type { AssessmentStatus, MissionClosureRequest, MissionReviewAgreement, Report, ResultContest, SentFinding } from '../../../types/database.types'

export interface MissionObservation extends Pick<ResultContest,
  'id' | 'assessment_id' | 'kind' | 'reason' | 'contested_at' | 'shown_level' | 'decision' | 'instruction' | 'response' | 'response_at' | 'file_path' | 'file_name'> {
  shown_findings: SentFinding[] | null
  control: {
    control_id: string
    status: AssessmentStatus
    auditor_id: string | null
    conformity_level: string | null
    control: { code: string; name: string } | null
    auditor: { first_name: string; last_name: string } | null
  }
  /** Personne du client, si son nom est connu. */
  author: string | null
}

/** `correcting` : le contrôle est rouvert ; `reviewing` : corrigé, à relire. */
export type ObservationState = 'to_examine' | 'correcting' | 'reviewing' | 'done'

export interface ObservationCounts { total: number; toExamine: number; correcting: number; reserves: number }

/** Ce qui se passe après la transmission : observations, demande de clôture et rapport final. */
export interface MissionFollowUp {
  observations: MissionObservation[]
  request: MissionClosureRequest | null
  /** Accord de l'associé demandé ou donné ; null s'il ne l'est pas encore. */
  agreement: MissionReviewAgreement | null
  /** Dernier accord annulé par un renvoi, tant qu'aucun autre n'est donné. */
  cancelled: MissionReviewAgreement | null
  report: Pick<Report, 'id' | 'file_path' | 'saved_at' | 'delivered_at'> | null
}

/** Seule la dernière observation d'un résultat suit la correction en cours. */
export function stateOf(o: MissionObservation, all: MissionObservation[]): ObservationState {
  if (o.decision === null) return 'to_examine'
  if (o.decision === 'kept' || o.control.status === 'approved' || nextOn(o, all)) return 'done'
  return o.control.status === 'submitted' || o.control.status === 'in_review' ? 'reviewing' : 'correcting'
}

function nextOn(o: MissionObservation, all: MissionObservation[]): MissionObservation | undefined {
  return all.filter((x) => x.assessment_id === o.assessment_id && x.contested_at > o.contested_at)
    .sort((a, b) => a.contested_at.localeCompare(b.contested_at))[0]
}

/** Niveau donné après cette observation, une fois la correction relue. */
export function levelAfter(o: MissionObservation, all: MissionObservation[]): string | null {
  return nextOn(o, all)?.shown_level ?? o.control.conformity_level
}

export function countObservations(all: MissionObservation[]): ObservationCounts {
  const states = all.map((o) => stateOf(o, all))
  return {
    total: all.length,
    toExamine: states.filter((s) => s === 'to_examine').length,
    correcting: states.filter((s) => s === 'correcting' || s === 'reviewing').length,
    reserves: all.filter((o) => o.kind === 'reserve').length,
  }
}

/** À examiner d'abord, puis en correction, puis les plus récentes. */
export function sortObservations(all: MissionObservation[]): MissionObservation[] {
  const rank: Record<ObservationState, number> = { to_examine: 0, reviewing: 1, correcting: 2, done: 3 }
  return [...all].sort((a, b) => rank[stateOf(a, all)] - rank[stateOf(b, all)] || b.contested_at.localeCompare(a.contested_at))
}
