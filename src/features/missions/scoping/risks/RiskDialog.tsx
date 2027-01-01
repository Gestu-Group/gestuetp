import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { Modal } from '../../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { MISSION_RISK_LEVELS } from '../../../../lib/constants'
import type { ControlInfo } from '../controls/controlIndex'
import { AREA, INPUT, LABEL } from '../formStyles'
import type { RiskDraft } from '../useScopingActions'
import { ControlPicker } from './ControlPicker'

interface RiskDialogProps {
  initial: RiskDraft
  /** Relier seulement : le risque lui-même n'est pas modifié. */
  linkOnly: boolean
  controls: ControlInfo[]
  saving: boolean
  onSave: (risk: RiskDraft) => Promise<string | null>
  /** Absent pour un nouveau risque. */
  onDelete?: () => void
  onClose: () => void
}

export function RiskDialog({ initial, linkOnly, controls, saving, onSave, onDelete, onClose }: RiskDialogProps): JSX.Element {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<RiskDraft>): void => setDraft((d) => ({ ...d, ...patch }))

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!draft.title.trim()) { setError('Nommez le risque.'); return }
    const refusal = await onSave(draft)
    if (refusal) setError(refusal)
    else onClose()
  }

  return (
    <Modal open onClose={onClose} title={linkOnly ? 'Relier des contrôles' : initial.id ? 'Modifier le risque' : 'Ajouter un risque'}>
      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
        {linkOnly ? <p className="text-[13px] text-gray-700">Risque : <strong className="font-semibold text-gray-900">{draft.title}</strong></p> : (
          <>
            <div>
              <label htmlFor="risque-titre" className={LABEL}>Risque</label>
              <input id="risque-titre" type="text" maxLength={300} className={INPUT} value={draft.title} onChange={(e) => set({ title: e.target.value })} />
            </div>
            <div>
              <label htmlFor="risque-niveau" className={LABEL}>Niveau</label>
              {/* Cast : les valeurs viennent de MISSION_RISK_LEVELS. */}
              <select id="risque-niveau" className={INPUT} value={draft.level} onChange={(e) => set({ level: e.target.value as RiskDraft['level'] })}>
                {MISSION_RISK_LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="risque-description" className={LABEL}>Description (facultative)</label>
              <textarea id="risque-description" rows={2} maxLength={5000} className={AREA} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
            </div>
            <div>
              <label htmlFor="risque-origine" className={LABEL}>Origine (facultative)</label>
              <input id="risque-origine" type="text" maxLength={300} placeholder="Exemple : entretien avec la direction" className={INPUT} value={draft.source} onChange={(e) => set({ source: e.target.value })} />
            </div>
          </>
        )}
        <ControlPicker text={`${draft.title} ${draft.description}`} controls={controls} value={draft.controlIds} onChange={(controlIds) => set({ controlIds })} />
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          {onDelete && !linkOnly && <button type="button" className="mr-auto min-h-11 text-[13px] font-semibold text-red-700 underline underline-offset-2" disabled={saving} onClick={onDelete}>Supprimer</button>}
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={onClose}>Annuler</button>
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={saving}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  )
}
