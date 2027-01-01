import { useId } from 'react'
import { NA_REASONS } from '../../../../lib/constants'
import type { NaReason } from '../../../../types/database.types'
import { AREA, HINT, INPUT, LABEL } from '../../scoping/formStyles'

interface NaReasonFieldsProps {
  reason: NaReason | null
  details: string
  /** Signaler ce qui manque, après un essai de soumission. */
  showErrors: boolean
  title?: string
  onReason: (reason: NaReason | null) => void
  onDetails: (details: string) => void
}

export function NaReasonFields({ reason, details, showErrors, title = 'Pourquoi ce contrôle ne s’applique pas', onReason, onDetails }: NaReasonFieldsProps): JSX.Element {
  const id = useId()
  const error = (missing: boolean, text: string): JSX.Element | null => (showErrors && missing ? <span role="alert" data-field-error className="mt-1 block text-[13px] font-normal text-red-700">{text}</span> : null)
  return (
    <div className="space-y-4">
      <label className={LABEL}>{title}
        <select required value={reason ?? ''} aria-invalid={showErrors && !reason} aria-describedby={id} className={`${INPUT} font-normal`}
          onChange={(e) => onReason(NA_REASONS.find((r) => r.value === e.target.value)?.value ?? null)}>
          <option value="">Choisir un motif</option>
          {NA_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        {error(!reason, 'Choisissez un motif.')}
      </label>
      <label className={LABEL}>Précisez
        <textarea required rows={3} maxLength={2000} value={details} aria-invalid={showErrors && !details.trim()} aria-describedby={id} onChange={(e) => onDetails(e.target.value)} className={`${AREA} font-normal`} />
        {error(!details.trim(), 'Précisez en une phrase.')}
      </label>
      <p id={id} className={HINT}>Votre équipe et le client lisent ce motif.</p>
    </div>
  )
}
