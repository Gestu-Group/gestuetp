import { supabase } from './supabase'

/** Nombre d'évaluations d'une mission pour un statut et un niveau de conformité. */
export interface AssessmentCount {
  mission_id: string
  status: string
  conformity_level: string | null
  n: number
}

export interface MissionStats {
  total: number
  evaluated: number
  submitted: number
  approved: number
  rejected: number
}

export const EMPTY_STATS: Readonly<MissionStats> = { total: 0, evaluated: 0, submitted: 0, approved: 0, rejected: 0 }

/** Compte les évaluations dans la base, sans les télécharger. */
export async function fetchAssessmentCounts(
  missionIds: string[],
  signal?: AbortSignal,
): Promise<{ data: AssessmentCount[]; error: { message: string } | null }> {
  if (missionIds.length === 0) return { data: [], error: null }
  const query = supabase.rpc('mission_assessment_stats', { p_mission_ids: missionIds })
  const { data, error } = await (signal ? query.abortSignal(signal) : query)
  return { data: data ?? [], error }
}

export function addCount(stats: MissionStats, row: AssessmentCount): MissionStats {
  return {
    total: stats.total + row.n,
    evaluated: stats.evaluated + (row.status === 'draft' ? 0 : row.n),
    submitted: stats.submitted + (row.status === 'submitted' ? row.n : 0),
    approved: stats.approved + (row.status === 'approved' ? row.n : 0),
    rejected: stats.rejected + (row.status === 'rejected' ? row.n : 0),
  }
}

export function statsByMission(rows: AssessmentCount[]): Map<string, MissionStats> {
  const map = new Map<string, MissionStats>()
  for (const row of rows) map.set(row.mission_id, addCount(map.get(row.mission_id) ?? EMPTY_STATS, row))
  return map
}

/** Part de contrôles approuvés, en pourcentage. */
export function approvedPct({ total, approved }: MissionStats): number {
  return total > 0 ? Math.round((approved / total) * 100) : 0
}
