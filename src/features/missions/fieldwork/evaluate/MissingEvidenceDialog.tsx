import { useState } from 'react'
import { Modal } from '../../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { EVIDENCE_GAP_REASONS } from '../../../../lib/constants'
import { AREA, INPUT, LABEL } from '../../scoping/formStyles'
import type { GapInput } from '../useAssessmentActions'
import { requestLabel } from '../evidence/requestLabel'
import type { EvidenceItem } from '../evidence/useControlEvidence'

interface MissingEvidenceDialogProps {
  missing: EvidenceItem[]
  reviewer: string | null
  busy: boolean
  /** Le client peut encore envoyer au moins un de ces documents. */
  canWait: boolean
  onWait: () => void
  onSubmit: (gap: GapInput) => void
  onClose: () => void
}

/** Prévient sans bloquer : l'auditeur dit pourquoi il soumet sans la preuve. */
export function MissingEvidenceDialog({ missing, reviewer, busy, canWait, onWait, onSubmit, onClose }: MissingEvidenceDialogProps): JSX.Element {
  const [reason, setReason] = useState<GapInput['reason'] | null>(null)
  const [details, setDetails] = useState('')
  const [tried, setTried] = useState(false)
  const many = missing.length > 1
  return (
    <Modal open onClose={onClose} title={many ? `${missing.length} preuves attendues manquent` : 'Une preuve attendue manque'}>
      <form className="space-y-4 text-[13px]" onSubmit={(e) => { e.preventDefault(); setTried(true); if (reason) onSubmit({ reason, details }) }}>
        <ul className="space-y-2">{missing.map((m) => <li key={m.evidence_catalog_id}><span className="block font-semibold text-gray-900">{m.name}</span><span className="text-gray-700">{requestLabel(m)}</span></li>)}</ul>
        <label className={LABEL}>{many ? 'Pourquoi soumettre sans elles ?' : 'Pourquoi soumettre sans elle ?'}
          <select value={reason ?? ''} aria-invalid={tried && !reason} onChange={(e) => setReason(EVIDENCE_GAP_REASONS.find((r) => r.value === e.target.value)?.value ?? null)} className={`${INPUT} font-normal`}>
            <option value="">Choisir une raison</option>
            {EVIDENCE_GAP_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
          {tried && !reason && <span role="alert" className="mt-1 block text-[13px] font-normal text-red-700">Choisissez une raison.</span>}
        </label>
        <label className={LABEL}>Précisez <span className="font-normal text-gray-600">(facultatif)</span>
          <textarea rows={2} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} className={`${AREA} font-normal`} />
        </label>
        <p className="text-gray-700">{reviewer ?? 'Le relecteur'} lira cette explication au moment de valider.</p>
        <div className="flex flex-wrap justify-end gap-2">
          {canWait ? <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onWait}>Attendre le client</button> : <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>Annuler</button>}
          <button type="submit" className={PRIMARY_BUTTON} disabled={busy}>{busy ? 'Envoi en cours...' : 'Soumettre quand même'}</button>
        </div>
      </form>
    </Modal>
  )
}
