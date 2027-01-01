import { useState } from 'react'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { AREA, LABEL } from '../scoping/formStyles'
import { readReturnDraft, saveReturnDraft } from './returnDrafts'

interface ReviewDecisionProps {
  assessmentId: string
  /** Absente : le contrôle peut seulement être renvoyé. */
  approve?: { label: string; onClick: () => void }
  /** Qui décide, ou ce qu'entraîne un renvoi. */
  hint?: string
  busy: boolean
  onReturn: (comment: string) => void
}

/** Décision sur le contrôle ouvert : le garder, ou le renvoyer avec ce qu'il faut corriger. */
export function ReviewDecision({ assessmentId, approve, hint, busy, onReturn }: ReviewDecisionProps): JSX.Element {
  const [returning, setReturning] = useState(() => readReturnDraft(assessmentId) !== '')
  const [comment, setComment] = useState(() => readReturnDraft(assessmentId))
  const [missing, setMissing] = useState(false)
  const send = (): void => {
    if (!returning) { setReturning(true); return }
    if (!comment.trim()) { setMissing(true); return }
    onReturn(comment.trim())
  }
  return (
    <div className="space-y-3 rounded-b-xl border-t border-gray-200 bg-white px-5 py-4 lg:sticky lg:-bottom-6">
      {hint && <p className="text-[13px] text-gray-800">{hint}</p>}
      {returning && (
        <label className={LABEL}>Ce qu&rsquo;il faut corriger
          <textarea rows={3} maxLength={2000} autoFocus={!comment} value={comment} aria-invalid={missing} aria-describedby={missing ? 'return-missing' : undefined}
            onChange={(e) => { setComment(e.target.value); saveReturnDraft(assessmentId, e.target.value); setMissing(false) }} className={`${AREA} font-normal`} />
          {missing && <span id="return-missing" role="alert" className="mt-1 block text-[13px] font-normal text-red-700">Dites à l&rsquo;auditeur ce qu&rsquo;il doit corriger.</span>}
        </label>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {returning && <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={busy} onClick={() => { setReturning(false); setComment(''); saveReturnDraft(assessmentId, ''); setMissing(false) }}>Annuler</button>}
        <button type="button" className={`${returning ? PRIMARY_BUTTON : SECONDARY_BUTTON} min-h-11`} disabled={busy} onClick={send}>{returning ? 'Renvoyer ce contrôle' : 'Renvoyer'}</button>
        {approve && !returning && <button type="button" className={`${PRIMARY_BUTTON} min-h-11`} disabled={busy} onClick={approve.onClick}>{busy ? 'Enregistrement...' : approve.label}</button>}
      </div>
    </div>
  )
}
