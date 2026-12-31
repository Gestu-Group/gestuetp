import { useState } from 'react'
import { Modal } from '../../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { plural } from '../../../../lib/plural'
import { CHECK } from '../../scoping/formStyles'
import type { LinkedTarget } from '../interControl'

interface SystemicPickerProps {
  findingLabel: string
  targets: LinkedTarget[]
  saving: boolean
  onConfirm: (assessmentIds: string[]) => void
  onClose: () => void
}

/** Reprend un constat sur les contrôles liés que l'auditeur évalue encore. */
export function SystemicPicker({ findingLabel, targets, saving, onConfirm, onClose }: SystemicPickerProps): JSX.Element {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const toggle = (id: string, on: boolean): void => setSelected((prev) => {
    const next = new Set(prev)
    if (on) next.add(id); else next.delete(id)
    return next
  })

  return (
    <Modal open onClose={onClose} title="Reprendre ce constat sur d’autres contrôles">
      <div className="space-y-4 text-[13px]">
        <p className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{findingLabel}</p>
        <p className="text-gray-700">Une seule action corrective couvrira tous ces contrôles. Seuls vos contrôles liés et pas encore soumis sont proposés.</p>
        <ul className="max-h-72 divide-y divide-gray-200 overflow-y-auto rounded-lg border border-gray-400">
          {targets.map((t) => (
            <li key={t.assessmentId}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-gray-50">
                <input type="checkbox" className={CHECK} checked={selected.has(t.assessmentId)} onChange={(e) => toggle(t.assessmentId, e.target.checked)} />
                <span className="min-w-0 text-gray-900 [overflow-wrap:anywhere]"><span className="text-gray-700">{t.code}</span> {t.name}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={SECONDARY_BUTTON} disabled={saving} onClick={onClose}>Annuler</button>
          <button type="button" className={PRIMARY_BUTTON} disabled={saving || selected.size === 0} onClick={() => onConfirm([...selected])}>{saving ? 'Envoi en cours...' : selected.size === 0 ? 'Reprendre le constat' : `Reprendre sur ${plural(selected.size, 'contrôle', 'contrôles')}`}</button>
        </div>
      </div>
    </Modal>
  )
}
