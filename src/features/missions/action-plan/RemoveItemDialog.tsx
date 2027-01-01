import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import { PLAN_REMOVAL_REASONS } from '../../../lib/constants'
import { AREA, HINT, INPUT, LABEL } from '../scoping/formStyles'
import type { PlanItem } from './planModel'
import type { PlanDraftApi } from './usePlanDraft'

/** Retrait motivé : l'écart reste dans le rapport, le client n'a rien à faire. */
export function RemoveItemDialog({ item, draft, onClose }: { item: PlanItem; draft: PlanDraftApi; onClose: () => void }): JSX.Element {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  const remove = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const chosen = PLAN_REMOVAL_REASONS.find((r) => r.value === reason)?.value
    if (!chosen) { setError('Choisissez un motif.'); return }
    if (chosen === 'other' && !note.trim()) { setError('Précisez le motif.'); return }
    const failure = await draft.decide(item, 'removed', chosen, note)
    if (failure) { setError(failure); return }
    toast.success('Action retirée du plan')
    onClose()
  }

  return (
    <Modal open onClose={draft.busy ? () => undefined : onClose} title="Retirer cette action du plan ?">
      <form onSubmit={(e) => void remove(e)} className="space-y-4 text-sm text-gray-800">
        <p className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{item.title}</p>
        <p>{item.findings.length > 1 ? `Ses ${item.findings.length} écarts restent` : 'L’écart reste'} dans le rapport, mais le client n&rsquo;aura rien à faire.</p>
        <div>
          <label htmlFor="remove-reason" className={LABEL}>Motif</label>
          <select id="remove-reason" value={reason} onChange={(e) => { setReason(e.target.value); setError(null) }} className={INPUT}>
            <option value="">Choisissez un motif</option>
            {PLAN_REMOVAL_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="remove-note" className={LABEL}>Précision</label>
          <p id="remove-note-aide" className={HINT}>Conservée dans le dossier. Obligatoire pour « Autre motif ».</p>
          <textarea id="remove-note" aria-describedby="remove-note-aide" rows={3} maxLength={1000} value={note} onChange={(e) => { setNote(e.target.value); setError(null) }} className={AREA} />
        </div>
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={draft.busy} onClick={onClose}>Annuler</button>
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={draft.busy}>{draft.busy ? 'Enregistrement...' : 'Retirer du plan'}</button>
        </div>
      </form>
    </Modal>
  )
}
