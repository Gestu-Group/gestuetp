import { useState } from 'react'
import type { ClientResult } from './clientResults'
import type { ResultDecisionApi } from './useResultDecision'

const MAX = 2000
type Mode = 'choose' | 'contest' | 'reserve'

const FORM = {
  contest: {
    label: 'Qu\'est-ce qui vous semble inexact ?',
    help: 'Obligatoire. Dites ce qui est faux ou oublié, et où se trouve la preuve.',
    missing: 'Expliquez ce qui vous semble inexact pour envoyer votre contestation.',
    submit: 'Envoyer la contestation', failed: 'Votre contestation n\'est pas partie',
  },
  reserve: {
    label: 'Quelle est votre réserve ?',
    help: 'Obligatoire. Le résultat est validé et votre réserve est conservée dans le dossier.',
    missing: 'Expliquez votre réserve pour valider ce résultat.',
    submit: 'Valider avec réserve', failed: 'Votre validation n\'est pas partie',
  },
} as const

interface Props {
  result: ClientResult
  /** L'équipe a déjà répondu à une contestation : la réserve devient possible. */
  canReserve: boolean
  api: ResultDecisionApi
  onDone: (message: string) => void
}

export function DecisionPanel({ result, canReserve, api, onDone }: Props): JSX.Element {
  const [mode, setMode] = useState<Mode>('choose')
  const [text, setText] = useState('')
  const [missing, setMissing] = useState(false)
  const open = (next: Mode): void => { setMode(next); setMissing(false); api.clearError() }

  const validate = async (): Promise<void> => {
    if (await api.send(result, 'validate', '')) onDone('Résultat validé')
  }
  const submit = async (kind: 'contest' | 'reserve'): Promise<void> => {
    if (!text.trim()) { setMissing(true); return }
    if (await api.send(result, kind, text)) onDone(kind === 'contest' ? 'Contestation envoyée' : 'Résultat validé avec réserve')
  }

  const failure = (title: string, kept: string): JSX.Element | null => api.error === null ? null : (
    <div role="alert" className="rounded-lg bg-red-50 border border-red-200 p-3 text-[13px] text-[#A93226]">
      <p className="font-semibold">{title}</p>
      <p>{kept}{api.error}</p>
    </div>
  )
  const primary = 'w-full px-4 py-2.5 rounded-lg bg-forest-700 text-white text-[14px] font-semibold hover:bg-forest-900 disabled:opacity-60'
  const secondary = 'w-full px-4 py-2.5 rounded-lg border border-gray-300 bg-white text-gray-900 text-[14px] font-semibold hover:border-forest-700 disabled:opacity-60'

  if (mode === 'choose') {
    return (
      <div className="space-y-3">
        {failure('Votre validation n\'est pas partie', '')}
        <button type="button" className={primary} disabled={api.sending} onClick={() => void validate()}>{api.sending ? 'Envoi en cours' : 'Valider ce résultat'}</button>
        {canReserve && <button type="button" className={secondary} disabled={api.sending} onClick={() => open('reserve')}>Valider avec réserve</button>}
        <button type="button" className={secondary} disabled={api.sending} onClick={() => open('contest')}>Contester</button>
        <p className="text-[12.5px] text-gray-600 leading-relaxed">
          Votre décision est transmise tout de suite à l&apos;équipe d&apos;audit. Vous ne pourrez pas la modifier.
        </p>
      </div>
    )
  }

  const form = FORM[mode]
  return (
    <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); void submit(mode) }}>
      <div>
        <label htmlFor="decision-text" className="block text-[13.5px] font-semibold text-gray-900">{form.label}</label>
        <p id="decision-help" className="text-[12.5px] text-gray-600 mb-1.5">{form.help}</p>
        <textarea id="decision-text" autoFocus rows={6} maxLength={MAX} value={text} disabled={api.sending}
          aria-describedby="decision-help" aria-invalid={missing}
          onChange={(e) => { setText(e.target.value); setMissing(false) }}
          className={`w-full px-3 py-2 rounded-lg border text-[14px] ${missing ? 'border-[#A93226]' : 'border-gray-400'}`} />
        {missing && <p role="alert" className="text-[12.5px] font-semibold text-[#A93226]">{form.missing}</p>}
      </div>
      {failure(form.failed, 'Votre texte est conservé. ')}
      <button type="submit" className={primary} disabled={api.sending}>
        {api.sending ? 'Envoi en cours' : api.error ? 'Réessayer l\'envoi' : form.submit}
      </button>
      <button type="button" className={secondary} disabled={api.sending} onClick={() => open('choose')}>Annuler</button>
    </form>
  )
}
