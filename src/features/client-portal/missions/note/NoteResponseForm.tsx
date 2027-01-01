import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { PRIMARY_BUTTON } from '../../../../components/ui/buttonStyles'

interface NoteResponseFormProps {
  sending: boolean
  error: string | null
  onSend: (agree: boolean, text: string) => Promise<boolean>
}

const OPTIONS = [
  { agree: true, label: 'Je suis d’accord avec ces conditions', text: 'Votre accord est daté et conservé avec la note.' },
  { agree: false, label: 'Je signale un point à corriger', text: 'L’équipe d’audit l’examine et peut partager une nouvelle version.' },
]

export function NoteResponseForm({ sending, error, onSend }: NoteResponseFormProps): JSX.Element {
  const [agree, setAgree] = useState<boolean | null>(null)
  const [text, setText] = useState('')
  const [missing, setMissing] = useState<string | null>(null)

  const submit = (e: FormEvent): void => {
    e.preventDefault()
    if (agree === null) { setMissing('Choisissez votre réponse.'); return }
    if (!agree && !text.trim()) { setMissing('Décrivez le point à corriger.'); return }
    setMissing(null)
    void onSend(agree, text.trim())
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <fieldset disabled={sending} className="space-y-2">
        <legend className="mb-2 text-base font-semibold text-gray-900">Votre réponse</legend>
        {OPTIONS.map((o) => (
          <label key={o.label} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${agree === o.agree ? 'border-forest-700 ring-1 ring-forest-700' : 'border-gray-400'}`}>
            <input type="radio" name="reponse-note" checked={agree === o.agree} onChange={() => { setAgree(o.agree); setMissing(null) }} className="mt-0.5 h-4 w-4 shrink-0 accent-forest-700" />
            <span className="min-w-0 text-[13px]"><span className="block font-semibold text-gray-900">{o.label}</span><span className="block text-gray-700">{o.text}</span></span>
          </label>
        ))}
      </fieldset>
      {agree !== null && (
        <div>
          <label htmlFor="note-message" className="block text-sm font-semibold text-gray-900">{agree ? 'Message (facultatif)' : 'Le point à corriger'}</label>
          <textarea id="note-message" rows={3} maxLength={2000} disabled={sending} value={text} onChange={(e) => setText(e.target.value)} className="mt-1.5 w-full rounded-lg border border-gray-400 bg-white px-3 py-2 text-sm text-gray-900" />
        </div>
      )}
      {missing && <p role="alert" className="text-[13px] font-semibold text-red-700">{missing}</p>}
      {error && <ErrorAlert message={error} />}
      <button type="submit" disabled={sending} className={`${PRIMARY_BUTTON} min-h-11 w-full sm:w-auto`}>{sending ? 'Envoi...' : 'Envoyer ma réponse'}</button>
    </form>
  )
}
