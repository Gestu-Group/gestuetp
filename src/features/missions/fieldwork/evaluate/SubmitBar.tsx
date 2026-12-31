import { AlertCircle, Check } from 'lucide-react'
import { PRIMARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { TEXT_LINK } from '../../frame/frameStyles'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

interface SubmitBarProps {
  state: SaveState
  savedAt: number | null
  label: string
  busy: boolean
  onSubmit: () => void
  onRetry: () => void
}

export function SubmitBar({ state, savedAt, label, busy, onSubmit, onRetry }: SubmitBarProps): JSX.Element {
  const at = savedAt ? new Date(savedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') : null
  return (
    <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-gray-200 bg-white px-5 py-3 lg:-bottom-6">
      <p role="status" className="flex min-h-6 items-center gap-2 text-[13px] text-gray-800">
        {state === 'error' ? <><AlertCircle size={15} aria-hidden="true" className="text-red-700" /> Non enregistré. <button type="button" className={TEXT_LINK} onClick={onRetry}>Réessayer</button></>
          : state === 'saving' ? 'Enregistrement...'
            : at && <><Check size={15} aria-hidden="true" className="text-green-700" /> Enregistré à {at}</>}
      </p>
      <button type="button" className={`${PRIMARY_BUTTON} min-h-11 max-sm:w-full`} disabled={busy} onClick={onSubmit}>{busy ? 'Envoi en cours...' : label}</button>
    </div>
  )
}
