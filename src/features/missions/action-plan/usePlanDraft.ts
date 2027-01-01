import { useCallback, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { PlanRemovalReason } from '../../../types/database.types'
import type { PlanItem } from './planModel'

const REFUSALS: Record<string, string> = {
  forbidden: 'Seuls le chef de mission et l’associé préparent le plan.',
  step: 'Le plan se prépare une fois la mission clôturée.',
  sent: 'Le plan vient d’être envoyé. Rechargez la page.',
  gone: 'Cette action n’existe plus : un collègue a regroupé ses écarts. Fermez cette fenêtre pour voir le plan à jour.',
  changed: 'Un collègue a modifié cette action entre-temps. Relisez-la, puis recommencez.',
  past: 'Cette date est déjà passée. Choisissez une date à venir.',
  invalid: 'Écrivez ce que le client doit faire et gardez au moins un écart.',
  always: 'Le plan d’un contrôle est toujours suivi.',
}
const UNREACHABLE = 'Le changement n’est pas enregistré. Vérifiez votre connexion, puis réessayez.'

export interface ItemEdit { title: string; deadline: string | null; findingIds: string[] }

export interface PlanDraftApi {
  busy: boolean
  /** Message à afficher, ou null si c'est enregistré. */
  save: (item: PlanItem, edit: ItemEdit) => Promise<string | null>
  decide: (item: PlanItem, state: PlanItem['state'], reason?: PlanRemovalReason, note?: string) => Promise<string | null>
  setOptions: (options: { followUp?: boolean; reminders?: boolean }) => Promise<string | null>
}

/** Modifications du brouillon. Chacune relit le plan : l'envoi part toujours de ce qui est affiché. */
export function usePlanDraft(missionId: string, onChanged: () => void): PlanDraftApi {
  const [busy, setBusy] = useState(false)

  const run = useCallback(async (call: PromiseLike<{ data: string | null; error: { message: string } | null }>): Promise<string | null> => {
    setBusy(true)
    const { data, error } = await call
    setBusy(false)
    if (error) { console.error('usePlanDraft:', error.message); return UNREACHABLE }
    if (data === 'ok' || data === 'gone' || data === 'changed' || data === 'sent') onChanged()
    return data === 'ok' ? null : REFUSALS[data ?? ''] ?? UNREACHABLE
  }, [onChanged])

  return {
    busy,
    save: (item, edit) => run(supabase.rpc('save_action_plan_item', {
      p_item_id: item.id, p_expected: item.updated_at, p_title: edit.title, p_deadline: edit.deadline, p_finding_ids: edit.findingIds,
    })),
    decide: (item, state, reason, note) => run(supabase.rpc('decide_action_plan_item', {
      p_item_id: item.id, p_expected: item.updated_at, p_state: state, p_reason: reason ?? null, p_note: note?.trim() || null,
    })),
    setOptions: ({ followUp, reminders }) => run(supabase.rpc('set_action_plan_options', {
      p_mission_id: missionId, p_follow_up: followUp ?? null, p_reminders: reminders ?? null,
    })),
  }
}
