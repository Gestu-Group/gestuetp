import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { ACTION_TEXT_MAX } from '../../../lib/constants'
import { PRIMARY_BUTTON } from '../../../components/ui/buttonStyles'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { longDate } from '../frame/missionDates'
import { AREA, HINT, LABEL } from '../scoping/formStyles'
import { isAfterDeadline } from './actionState'
import type { DecisionAction } from './usePlanServer'

interface Choice { action: DecisionAction; label: string; effect: string; ask?: string }

function choicesFor(car: ActionPlanCAR): Choice[] {
  if (car.status === 'proof_submitted') return [
    { action: 'accept_proof', label: 'Accepter la preuve', effect: 'L’action est terminée.' },
    { action: 'reject_proof', label: 'Demander une autre preuve', effect: 'L’action revient au client avec votre message.', ask: 'Ce qui manque' },
  ]
  const date = car.client_target_date
  return [
    { action: 'accept', label: 'Accepter la réponse', effect: date && isAfterDeadline(car) ? `La nouvelle échéance devient le ${longDate(date)}.` : date ? `Le client terminera l’action avant le ${longDate(date)}.` : 'Le client peut réaliser l’action.' },
    { action: 'request_precision', label: 'Demander une précision', effect: 'L’action revient au client avec votre message. L’échéance ne change pas.', ask: 'Ce qu’il faut préciser' },
    { action: 'reject', label: 'Ne pas retenir la réponse', effect: 'Le client doit proposer une autre action.', ask: 'Pourquoi elle ne convient pas' },
  ]
}
const MIN = 5

/** Décision sur l'envoi du client. Chaque choix dit ce qu'il entraîne. */
export function ActionDecisionForm({ car, busy, error, comment, onComment, onDecide }: { car: ActionPlanCAR; busy: boolean; error: string | null; comment: string; onComment: (text: string) => void; onDecide: (action: DecisionAction, comment: string) => void }): JSX.Element {
  const [action, setAction] = useState<DecisionAction | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const choices = choicesFor(car)
  const chosen = choices.find((c) => c.action === action)
  const send = (e: FormEvent): void => {
    e.preventDefault()
    if (!chosen) { setProblem('Choisissez une décision.'); return }
    if (chosen.ask && comment.trim().length < MIN) { setProblem('Expliquez au client ce que vous attendez.'); return }
    setProblem(null)
    onDecide(chosen.action, chosen.ask ? comment : '')
  }
  return (
    <form onSubmit={send} className={`${CARD} space-y-4`}>
      <fieldset className="space-y-2" disabled={busy}>
        <legend className={CARD_TITLE}>Votre décision</legend>
        {choices.map((c) => (
          <label key={c.action} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 text-[13px] ${action === c.action ? 'border-forest-700 bg-forest-50' : 'border-gray-300'}`}>
            <input type="radio" name="decision" className="mt-0.5 h-5 w-5 shrink-0 accent-forest-700" checked={action === c.action} onChange={() => { setAction(c.action); setProblem(null) }} />
            <span><span className="block text-sm font-semibold text-gray-900">{c.label}</span><span className="text-gray-700">{c.effect}</span></span>
          </label>
        ))}
      </fieldset>
      {chosen?.ask && (
        <div>
          <label htmlFor="decision-comment" className={LABEL}>{chosen.ask}</label>
          <p id="decision-aide" className={HINT}>Le client lira ce message.</p>
          <textarea id="decision-comment" aria-describedby="decision-aide" rows={4} maxLength={ACTION_TEXT_MAX} value={comment} disabled={busy} onChange={(e) => onComment(e.target.value)} className={AREA} />
        </div>
      )}
      {(problem ?? error) && <ErrorAlert message={problem ?? error ?? ''} />}
      <div className="flex justify-end"><button type="submit" className={`${PRIMARY_BUTTON} min-h-11 w-full sm:w-auto`} disabled={busy}>{busy ? 'Envoi...' : 'Envoyer la décision'}</button></div>
    </form>
  )
}
