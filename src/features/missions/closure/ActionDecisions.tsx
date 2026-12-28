import { useEffect, useRef, useState } from 'react'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import type { VerifyAction } from './useCARVerification'

interface Choice { action: VerifyAction; label: string; tone: string; /** Texte à écrire au client avant d'envoyer. */ ask?: string; help?: string }

const YES = 'text-white bg-forest-700 border border-forest-700 hover:bg-forest-900'
const ASK = 'text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100'
const NO = 'text-red-700 bg-red-50 border border-red-300 hover:bg-red-100'
const PLAIN = 'text-gray-800 bg-white border border-gray-300 hover:border-forest-700'

const CLOSE: Choice = {
  action: 'close_without_proof', label: 'Clore sans preuve', tone: PLAIN, ask: 'Pourquoi clore sans preuve ?',
  help: 'Par exemple après une vérification sur place. Le client lira ce motif.',
}
const CHOICES: Partial<Record<ActionPlanCAR['status'], Choice[]>> = {
  open: [CLOSE],
  client_responded: [
    { action: 'accept', label: 'Accepter le plan', tone: YES },
    { action: 'request_precision', label: 'Demander une précision', tone: ASK, ask: 'Précision attendue' },
    { action: 'reject', label: 'Rejeter', tone: NO, ask: 'Motif du rejet' }, CLOSE,
  ],
  in_progress: [CLOSE],
  proof_submitted: [
    { action: 'accept_proof', label: 'Accepter la preuve et clore', tone: YES },
    { action: 'reject_proof', label: 'Preuve insuffisante', tone: ASK, ask: 'Ce qui manque', help: 'L\'action revient au client avec ce message.' },
  ],
}

interface Props {
  status: ActionPlanCAR['status']
  busy: boolean
  /** Vrai si la décision est enregistrée. */
  onDecide: (action: VerifyAction, comment?: string) => Promise<boolean>
}

/** Décisions possibles du chef de mission ou de l'associé, selon l'étape de l'action. */
export function ActionDecisions({ status, busy, onDecide }: Props): JSX.Element | null {
  const [asking, setAsking] = useState<Choice | null>(null)
  const [comment, setComment] = useState('')
  const choices = CHOICES[status]
  // « Annuler » rend le clavier au bouton d'où l'on vient.
  const from = useRef<VerifyAction | null>(null)
  useEffect(() => { if (!asking && from.current) document.getElementById(`decision-${from.current}`)?.focus() }, [asking])
  if (!choices) return null

  if (!asking) {
    return (
      <div className="flex flex-wrap gap-2 pt-2">
        {choices.map((c) => (
          <button key={c.action} id={`decision-${c.action}`} type="button" disabled={busy} onClick={() => { from.current = c.action; if (c.ask) setAsking(c); else void onDecide(c.action) }}
            className={`px-3 py-2 text-[13px] font-semibold rounded-lg disabled:opacity-50 ${c.tone}`}>{c.label}</button>
        ))}
      </div>
    )
  }

  const ready = comment.trim().length >= 5
  return (
    <form className="space-y-2 pt-2" onSubmit={(e) => { e.preventDefault(); if (ready) void onDecide(asking.action, comment.trim()) }}>
      <label htmlFor="decision-motif" className="block text-[13px] font-semibold text-gray-900">{asking.ask}</label>
      <p id="decision-aide" className="text-[12.5px] text-gray-600">{asking.help ?? 'Le client lira ce message.'} 5 caractères au moins.</p>
      <textarea id="decision-motif" aria-describedby="decision-aide" autoFocus rows={3} maxLength={2000} value={comment} disabled={busy}
        onChange={(e) => setComment(e.target.value)} className="w-full text-sm border border-gray-400 rounded-lg p-2" />
      <div className="flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={() => { setAsking(null); setComment('') }} className={`px-3 py-2 text-[13px] font-semibold rounded-lg ${PLAIN}`}>Annuler</button>
        <button type="submit" disabled={busy || !ready} className={`px-3 py-2 text-[13px] font-semibold rounded-lg disabled:opacity-50 ${YES}`}>{busy ? 'Envoi en cours' : asking.label}</button>
      </div>
    </form>
  )
}
