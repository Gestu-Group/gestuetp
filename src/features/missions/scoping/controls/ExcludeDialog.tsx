import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { Modal } from '../../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { EXCLUSION_REASONS } from '../../../../lib/constants'
import { AREA, LABEL } from '../formStyles'

export interface ExcludeTarget { id: string; code: string; name: string; reason?: string; fromClientAnswer: boolean }

interface ExcludeDialogProps {
  target: ExcludeTarget
  saving: boolean
  onExclude: (reason: string) => Promise<string | null>
  onClose: () => void
}

const OTHER = EXCLUSION_REASONS[EXCLUSION_REASONS.length - 1]

export function ExcludeDialog({ target, saving, onExclude, onClose }: ExcludeDialogProps): JSX.Element {
  const [reason, setReason] = useState<string>(target.reason ? OTHER : '')
  const [detail, setDetail] = useState(target.reason ?? '')
  const [error, setError] = useState<string | null>(null)
  const other = reason === OTHER

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const text = other ? detail.trim() : [reason, detail.trim()].filter(Boolean).join('. ')
    if (!reason) { setError('Choisissez un motif.'); return }
    if (!text) { setError('Précisez le motif.'); return }
    const refusal = await onExclude(text)
    if (refusal) setError(refusal)
    else onClose()
  }

  return (
    <Modal open onClose={onClose} title="Exclure ce contrôle ?">
      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
        <p className="text-[13px] text-gray-700"><strong className="font-semibold text-gray-900">{target.name}</strong> ({target.code}). Le motif figure dans la note de cadrage.</p>
        <fieldset className="space-y-1">
          <legend className={LABEL}>Motif</legend>
          {EXCLUSION_REASONS.map((r) => (
            <label key={r} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[13px] text-gray-900">
              <input type="radio" name="motif-exclusion" className="h-4 w-4 shrink-0 accent-forest-700" checked={reason === r} onChange={() => { setReason(r); setError(null) }} />{r}
            </label>
          ))}
        </fieldset>
        <div>
          <label htmlFor="exclusion-precision" className={LABEL}>Précision{other ? '' : ' (facultative)'}</label>
          <textarea id="exclusion-precision" rows={3} maxLength={900} className={AREA} value={detail} onChange={(e) => setDetail(e.target.value)} />
        </div>
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={onClose}>Annuler</button>
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={saving}>{saving ? 'Enregistrement...' : 'Exclure le contrôle'}</button>
        </div>
      </form>
    </Modal>
  )
}
