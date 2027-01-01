import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../../../lib/supabase'
import { useAutosave, type AutosaveStatus } from '../../../../hooks/useAutosave'
import type { MissionScope } from '../../../../types/database.types'
import { periodError, type ScopeDraft } from './scopeDraft'

interface ScopeForm {
  draft: ScopeDraft
  set: (patch: Partial<ScopeDraft>) => void
  status: AutosaveStatus
  lastSavedAt: number | null
  refusal: string | null
  /** Enregistre tout de suite, même si rien n'a changé depuis la proposition de départ. */
  saveNow: () => Promise<boolean>
}

const REFUSALS: Record<string, string> = {
  forbidden: 'Seuls le chef de mission et l’associé peuvent modifier le cadrage.',
  closed: 'La mission est clôturée : son cadrage ne change plus.',
  changed: 'Un collègue a modifié cette partie pendant votre saisie. Copiez votre texte, puis rechargez la page.',
  invalid: 'Un texte ou une liste est trop long. Raccourcissez, puis réessayez.',
}

/** Partie « Mission » : enregistrée au fil de la saisie, sans écraser le travail d'un collègue. */
export function useScopeForm(missionId: string, scope: MissionScope | null, initial: ScopeDraft, visible: boolean, readOnly: boolean, onSaved: () => void): ScopeForm {
  const [draft, setDraft] = useState(initial)
  const [refusal, setRefusal] = useState<string | null>(null)
  const version = useRef(scope?.updated_at ?? null)
  // Une période inversée n'empêche pas d'enregistrer le reste : la dernière période valide est gardée.
  const period = useRef({ period_start: initial.period_start, period_end: initial.period_end })
  // Un enregistrement attend le précédent : chacun part de la dernière version.
  const queue = useRef<Promise<boolean>>(Promise.resolve(true))

  const send = useCallback(async (value: ScopeDraft): Promise<boolean> => {
    if (!periodError(value)) period.current = { period_start: value.period_start, period_end: value.period_end }
    const { data, error } = await supabase.rpc('save_mission_scope', { p_mission_id: missionId, p_expected: version.current, p_scope: { ...value, ...period.current } })
    if (error || data?.status !== 'ok') {
      if (error) console.error('save_mission_scope:', error.message)
      setRefusal(REFUSALS[data?.status ?? ''] ?? 'Vos changements ne sont pas enregistrés. Vérifiez votre connexion, puis réessayez.')
      return false
    }
    version.current = data.updated_at ?? null
    setRefusal(null)
    onSaved()
    return true
  }, [missionId, onSaved])

  const save = useCallback((value: ScopeDraft): Promise<boolean> => {
    queue.current = queue.current.then(() => send(value))
    return queue.current
  }, [send])

  const { status, lastSavedAt, flush } = useAutosave({ value: draft, onSave: save, disabled: readOnly })
  // Changer de partie ne perd pas les derniers mots.
  const pending = useRef(flush)
  useEffect(() => { pending.current = readOnly ? async () => true : flush }, [flush, readOnly])
  useEffect(() => { if (!visible) void pending.current() }, [visible])
  useEffect(() => () => { void pending.current() }, [])

  const saveNow = useCallback(async () => (await flush()) && (version.current !== null || save(draft)), [draft, flush, save])
  const set = useCallback((patch: Partial<ScopeDraft>) => setDraft((d) => ({ ...d, ...patch })), [])
  return { draft, set, status, lastSavedAt, refusal, saveNow }
}
