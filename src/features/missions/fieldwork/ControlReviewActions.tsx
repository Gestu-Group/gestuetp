import { useState } from 'react'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import { AREA, LABEL } from '../scoping/formStyles'

export type ReviewerRole = 'lead' | 'associate' | 'none'

interface ControlReviewActionsProps {
  assessmentId: string
  reviewerRole: ReviewerRole
  /** Le chef de mission a déjà approuvé : la décision revient à l'associé. */
  leadApproved: boolean
  onReview: (id: string, decision: 'approved' | 'rejected', comment: string) => Promise<boolean>
}

/** Relecture d'un contrôle soumis par un collègue. */
export function ControlReviewActions({ assessmentId, reviewerRole, leadApproved, onReview }: ControlReviewActionsProps): JSX.Element {
  const toast = useToast()
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  if (reviewerRole !== (leadApproved ? 'associate' : 'lead')) {
    return <p className="border-t border-gray-200 px-5 py-4 text-[13px] text-gray-800">{leadApproved ? 'Ce contrôle attend la décision de l’associé.' : 'Ce contrôle attend d’abord la décision du chef de mission.'}</p>
  }
  const decide = async (decision: 'approved' | 'rejected'): Promise<void> => {
    if (decision === 'rejected' && !comment.trim()) { toast.warn('Dites à l’auditeur ce qu’il doit corriger.'); return }
    setBusy(true)
    const ok = await onReview(assessmentId, decision, comment.trim())
    setBusy(false)
    if (!ok) return
    setComment('')
    toast.success(decision === 'approved' ? 'Contrôle approuvé' : 'Contrôle renvoyé à l’auditeur')
  }
  return (
    <div className="space-y-3 border-t border-gray-200 px-5 py-4">
      <label className={LABEL}>Message à l’auditeur <span className="font-normal text-gray-600">(obligatoire pour renvoyer)</span>
        <textarea rows={2} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} className={`${AREA} font-normal`} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => void decide('approved')}>Approuver</button>
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void decide('rejected')}>Renvoyer à l’auditeur</button>
      </div>
    </div>
  )
}
