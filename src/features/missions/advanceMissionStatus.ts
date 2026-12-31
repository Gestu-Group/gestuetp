import { supabase } from '../../lib/supabase'
import type { MissionStatus } from '../../types/database.types'

/**
 * Fait avancer une mission depuis le navigateur. Seul le passage des travaux à la revue interne
 * y est permis (migrations 00380 et 00417) ; le cadrage se termine par finish_scoping.
 * false si rien n'a changé : la base filtre sans erreur une mission non modifiable.
 */
export async function advanceMissionStatus(missionId: string, from: MissionStatus, to: MissionStatus): Promise<boolean> {
  const { data, error } = await supabase
    .from('missions')
    .update({ status: to })
    .eq('id', missionId).eq('status', from)
    .select('id')
  if (error) { console.error('[advanceMissionStatus]', error.message); return false }
  return (data ?? []).length > 0
}
