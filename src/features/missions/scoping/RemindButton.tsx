import { useState } from 'react'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { ROW_BUTTON } from './formStyles'

/** Relance du client : questionnaire et documents attendus, dans un même message. */
export function RemindButton({ onRemind }: { onRemind: () => Promise<void> }): JSX.Element {
  const [busy, setBusy] = useState(false)
  const remind = async (): Promise<void> => {
    setBusy(true)
    await onRemind()
    setBusy(false)
  }
  return <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON}`} disabled={busy} onClick={() => void remind()}>{busy ? 'Envoi...' : 'Relancer le client'}</button>
}
