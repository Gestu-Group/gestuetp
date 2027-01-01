import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { Modal } from '../../../components/ui/Modal'
import { PRIMARY_BUTTON, QUIET_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { AREA, HINT, INPUT, LABEL } from '../scoping/formStyles'
import { todayIso } from './actionState'
import { FindingPicker } from './FindingPicker'
import { itemDeadline, type PlanItem } from './planModel'
import type { PlanDraftApi } from './usePlanDraft'

interface EditItemDialogProps { item: PlanItem; items: PlanItem[]; draft: PlanDraftApi; onClose: () => void; onRemove: () => void }

/** Ce que le client doit faire, pour quand, et pour quels écarts. */
export function EditItemDialog({ item, items, draft, onClose, onRemove }: EditItemDialogProps): JSX.Element {
  const proposed = itemDeadline(item)
  const [title, setTitle] = useState(item.title)
  const [deadline, setDeadline] = useState(proposed)
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(item.findings.map((f) => f.id)))
  const [error, setError] = useState<string | null>(null)

  const save = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!title.trim()) { setError('Écrivez ce que le client doit faire.'); return }
    if (chosen.size === 0) { setError('Gardez au moins un écart, ou retirez l’action du plan.'); return }
    if (!deadline || deadline < todayIso()) { setError('Choisissez une date à venir.'); return }
    // Une date laissée telle que proposée continue de suivre le jour de l'envoi.
    const failure = await draft.save(item, { title: title.trim(), deadline: deadline === proposed ? item.deadline : deadline, findingIds: [...chosen] })
    if (failure) setError(failure)
    else onClose()
  }

  return (
    <Modal open onClose={draft.busy ? () => undefined : onClose} title="Modifier l’action">
      <form onSubmit={(e) => void save(e)} className="space-y-4">
        <div>
          <label htmlFor="item-title" className={LABEL}>Ce que le client doit faire</label>
          <textarea id="item-title" rows={3} maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} className={AREA} />
        </div>
        <div>
          <label htmlFor="item-deadline" className={LABEL}>À terminer avant le</label>
          <input id="item-deadline" type="date" min={todayIso()} value={deadline} onChange={(e) => setDeadline(e.target.value)} className={INPUT} />
          {item.deadline === null && <p className={`${HINT} mt-1`}>Date proposée si le plan part aujourd&rsquo;hui.</p>}
        </div>
        <FindingPicker item={item} items={items} chosen={chosen} onChange={setChosen} />
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={`${QUIET_BUTTON} min-h-11 sm:mr-auto`} disabled={draft.busy} onClick={onRemove}>Retirer du plan</button>
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={draft.busy} onClick={onClose}>Annuler</button>
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={draft.busy}>{draft.busy ? 'Enregistrement...' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  )
}
