import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog'
import type { ClientResult } from './clientResults'

interface Props {
  open: boolean
  results: ClientResult[]
  remaining: number
  sending: boolean
  error: string | null
  onConfirm: () => void
  onClose: () => void
}

export function ApproveAllDialog({ open, results, remaining, sending, error, onConfirm, onClose }: Props): JSX.Element {
  return (
    <ConfirmDialog open={open} busy={sending} onConfirm={onConfirm} onClose={onClose}
      title={`Valider ${results.length} résultats sans écart ?`} confirmLabel={`Valider les ${results.length} résultats`}
      message={
        <div className="space-y-3">
          <ul className="max-h-56 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100" tabIndex={0} aria-label="Résultats concernés">
            {results.map((r) => (
              <li key={r.id} className="px-3 py-2 text-[13px] text-gray-900 break-words">
                <span className="font-mono font-semibold text-forest-700">{r.code}</span> {r.name}
              </li>
            ))}
          </ul>
          <p>Votre décision est transmise tout de suite et ne pourra pas être modifiée.</p>
          {remaining > 0 && <p>{remaining > 1 ? `Les ${remaining} autres résultats resteront à examiner un par un.` : 'L\'autre résultat restera à examiner.'}</p>}
          {error && <p role="alert" className="font-semibold text-[#A93226]">La validation n&apos;est pas partie. {error}</p>}
        </div>
      } />
  )
}
