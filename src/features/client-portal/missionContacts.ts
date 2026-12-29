import { supabase } from '../../lib/supabase'

/** Qui conduit une mission, par le nom seulement. */
export interface MissionContact { cabinet_name: string | null; lead_name: string | null }

const UNKNOWN: MissionContact = { cabinet_name: null, lead_name: null }

/** Contact de chaque mission du client. En cas de panne, les noms manquent mais les missions s'affichent. */
export async function readMissionContacts(signal?: AbortSignal): Promise<(missionId: string) => MissionContact> {
  const query = supabase.rpc('client_mission_contacts')
  const { data, error } = await (signal ? query.abortSignal(signal) : query)
  if (error && !signal?.aborted) console.error('[readMissionContacts]', error.message)
  const contacts = new Map((data ?? []).map((c) => [c.mission_id, { cabinet_name: c.provider_name, lead_name: c.lead_name }]))
  return (missionId) => contacts.get(missionId) ?? UNKNOWN
}
