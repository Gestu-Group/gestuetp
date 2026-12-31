import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { INDEPENDENCE_LINKS } from '../../../../lib/constants'
import { supabase } from '../../../../lib/supabase'
import type { MissionIndependence } from '../../../../types/database.types'
import { AREA, HINT, INPUT, LABEL } from '../../scoping/formStyles'
import { FAILED, REFUSED } from './independenceState'

interface DeclarationFormProps {
  missionId: string
  /** Ce avec quoi la personne peut avoir un lien. */
  subject: string
  previous: MissionIndependence | undefined
  onSent: () => void
  onCancel?: () => void
}

export function DeclarationForm({ missionId, subject, previous, onSent, onCancel }: DeclarationFormProps): JSX.Element {
  const [answer, setAnswer] = useState(previous?.answer ?? null)
  const [kind, setKind] = useState<string>(previous?.link_kind ?? '')
  const [details, setDetails] = useState(previous?.details ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!answer) { setError('Choisissez une réponse.'); return }
    if (answer === 'link' && (!kind || !details.trim())) { setError('Indiquez la nature du lien et précisez-le.'); return }
    setBusy(true)
    setError(null)
    const { data, error: failure } = await supabase.rpc('declare_independence', { p_mission_id: missionId, p_answer: answer, p_kind: answer === 'link' ? kind : null, p_details: answer === 'link' ? details : null })
    setBusy(false)
    if (failure || data !== 'ok') {
      console.error('declare_independence:', failure?.message ?? data)
      setError(REFUSED[String(data)] ?? FAILED)
      return
    }
    onSent()
  }

  const choice = (value: 'none' | 'link', label: string, hint?: string): JSX.Element => (
    <label className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 text-[13px] ${answer === value ? 'border-forest-700 bg-forest-50' : 'border-gray-300'}`}>
      <input type="radio" name="independance" className="mt-0.5 h-5 w-5 shrink-0 accent-forest-700" checked={answer === value} onChange={() => setAnswer(value)} />
      <span><span className="block font-medium text-gray-900">{label}</span>{hint && <span className="block text-gray-600">{hint}</span>}</span>
    </label>
  )

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="space-y-3">
      <fieldset className="space-y-2.5"><legend className="sr-only">Lien avec {subject}</legend>
        {choice('none', 'Je n’ai aucun lien')}
        {choice('link', 'J’ai un lien à signaler', 'Cela ne vous écarte pas forcément de la mission.')}
      </fieldset>
      {answer === 'link' && <>
        <div><label htmlFor="lien-nature" className={LABEL}>Nature du lien</label>
          <select id="lien-nature" className={INPUT} value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Choisir</option>{INDEPENDENCE_LINKS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}</select></div>
        <div><label htmlFor="lien-details" className={LABEL}>Précisez</label><p className={HINT}>Dites le domaine et la période, sans détail personnel inutile.</p>
          <textarea id="lien-details" rows={3} maxLength={2000} className={AREA} value={details} onChange={(e) => setDetails(e.target.value)} /></div>
      </>}
      {error && <ErrorAlert message={error} />}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={busy}>{busy ? 'Envoi...' : 'Envoyer ma réponse'}</button>
        {onCancel && <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={onCancel}>Annuler</button>}
      </div>
    </form>
  )
}
