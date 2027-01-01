import { useCallback, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import type { CalendarSlot } from '../../../../types/database.types'

export interface CalendarChange { slot: CalendarSlot; domainId: string | null; start: string | null; end: string | null }

const REFUSED: Record<string, string> = {
  forbidden: 'Seuls les responsables de la mission peuvent changer le calendrier.',
  closed: 'La mission est clôturée : son calendrier ne change plus.',
  invalid: 'Indiquez une date de début et une date de fin, dans l’ordre.',
}

/** Enregistre des dates, l'une après l'autre. Rend un message en cas d'échec. */
export function useCalendarSave(missionId: string, onSaved: () => void): { save: (changes: CalendarChange[]) => Promise<string | null>; saving: boolean } {
  const [saving, setSaving] = useState(false)
  const save = useCallback(async (changes: CalendarChange[]): Promise<string | null> => {
    setSaving(true)
    let failure: string | null = null
    for (const c of changes) {
      const { data, error } = await supabase.rpc('set_mission_dates', { p_mission_id: missionId, p_slot: c.slot, p_domain_id: c.domainId, p_start: c.start, p_end: c.end })
      if (error || data !== 'ok') {
        console.error('set_mission_dates:', error?.message ?? data)
        failure = REFUSED[String(data)] ?? 'Dates non enregistrées. Réessayez dans un instant.'
        break
      }
    }
    setSaving(false)
    onSaved()
    return failure
  }, [missionId, onSaved])
  return { save, saving }
}
