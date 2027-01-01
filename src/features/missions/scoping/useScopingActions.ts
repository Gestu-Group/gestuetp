import { useCallback, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import type { RiskLevel } from '../../../types/database.types'

export interface RiskDraft {
  id: string | null
  title: string
  level: RiskLevel
  description: string
  source: string
  controlIds: string[]
}

export interface ScopingActions {
  saving: boolean
  /** Renvoient null si tout est enregistré, sinon le message à afficher. */
  exclude: (controlId: string, reason: string, fromClientAnswer: boolean) => Promise<string | null>
  include: (exclusionId: string) => Promise<string | null>
  saveRisk: (risk: RiskDraft) => Promise<string | null>
  removeRisk: (id: string) => Promise<string | null>
}

const RETRY = 'Enregistrement impossible. Réessayez dans un instant.'
const NOT_ALLOWED = 'Seuls le chef de mission et l’associé peuvent modifier le cadrage.'

/** Refus de la base (guard_mission_exclusion, migration 00417). */
const EXCLUSION_REFUSALS: Record<string, string> = {
  scope_frozen: 'La revue a commencé : les contrôles audités ne changent plus.',
  reason_required: 'Indiquez le motif de l’exclusion, en 1 000 caractères au plus.',
  already_evaluated: 'Ce contrôle a déjà été évalué : il ne peut plus être exclu.',
  wrong_control: 'Ce contrôle ne fait pas partie du référentiel de la mission.',
}
const RISK_REFUSALS: Record<string, string> = {
  forbidden: NOT_ALLOWED,
  closed: 'La mission est clôturée : les risques ne changent plus.',
  gone: 'Ce risque a été supprimé par un collègue.',
  invalid: 'Un contrôle choisi n’est plus audité, ou un texte est trop long. Vérifiez, puis réessayez.',
}

function exclusionMessage(error: { code?: string; hint?: string | null; message: string }): string {
  console.error('[cadrage] exclusion:', error.message)
  if (error.code === '42501') return NOT_ALLOWED
  if (error.code === '23505') return 'Ce contrôle est déjà exclu. Rechargez la page.'
  return EXCLUSION_REFUSALS[error.hint ?? ''] ?? RETRY
}

export function useScopingActions(missionId: string, onSaved: () => void): ScopingActions {
  const [saving, setSaving] = useState(false)

  const run = useCallback(async (work: () => Promise<string | null>): Promise<string | null> => {
    setSaving(true)
    const refusal = await work().catch((err: unknown) => { console.error('[cadrage]', err); return RETRY })
    setSaving(false)
    if (!refusal) onSaved()
    return refusal
  }, [onSaved])

  const exclude = useCallback<ScopingActions['exclude']>((controlId, reason, fromClientAnswer) => run(async () => {
    const { error } = await supabase.from('mission_exclusions').insert({ mission_id: missionId, control_id: controlId, reason, from_client_answer: fromClientAnswer })
    return error ? exclusionMessage(error) : null
  }), [missionId, run])

  const include = useCallback<ScopingActions['include']>((exclusionId) => run(async () => {
    const { data, error } = await supabase.from('mission_exclusions').delete().eq('id', exclusionId).select('id')
    if (error) return exclusionMessage(error)
    return (data ?? []).length > 0 ? null : 'Ce contrôle a déjà été remis, ou vous n’avez pas ce droit.'
  }), [run])

  const saveRisk = useCallback<ScopingActions['saveRisk']>((risk) => run(async () => {
    const { data, error } = await supabase.rpc('save_mission_risk', {
      p_mission_id: missionId, p_risk_id: risk.id, p_title: risk.title, p_level: risk.level,
      p_description: risk.description, p_source: risk.source, p_control_ids: risk.controlIds,
    })
    if (error) { console.error('save_mission_risk:', error.message); return RETRY }
    return data === 'ok' ? null : RISK_REFUSALS[data] ?? RETRY
  }), [missionId, run])

  const removeRisk = useCallback<ScopingActions['removeRisk']>((id) => run(async () => {
    const { data, error } = await supabase.from('mission_risks').delete().eq('id', id).select('id')
    if (error) { console.error('[cadrage] risque:', error.message); return RETRY }
    return (data ?? []).length > 0 ? null : 'Ce risque a déjà été supprimé, ou vous n’avez pas ce droit.'
  }), [run])

  return { saving, exclude, include, saveRisk, removeRisk }
}
