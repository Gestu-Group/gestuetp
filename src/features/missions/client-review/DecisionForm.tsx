import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { PRIMARY_BUTTON } from '../../../components/ui/buttonStyles'
import type { MissionObservation } from './observationState'
import { useObservationDecision, type Decision } from './useObservationDecision'

interface DecisionFormProps {
  observation: MissionObservation
  /** Autres observations encore à examiner. */
  remaining: number
  associateName: string | null
  onDecided: (decision: Decision['decision']) => void
}

const AREA = 'mt-1.5 w-full rounded-lg border border-gray-400 bg-white px-3 py-2 text-sm text-gray-900'

export function DecisionForm({ observation: o, remaining, associateName, onDecided }: DecisionFormProps): JSX.Element {
  const [decision, setDecision] = useState<Decision['decision'] | null>(null)
  const [response, setResponse] = useState('')
  const [instruction, setInstruction] = useState('')
  const [missing, setMissing] = useState<string | null>(null)
  const { saving, error, decide } = useObservationDecision()
  const auditor = o.control.auditor?.first_name ? `${o.control.auditor.first_name} ${o.control.auditor.last_name}` : 'l’auditeur'
  const options = [
    { key: 'kept', label: 'Maintenir la conclusion', text: o.kind === 'reserve' ? 'La réserve et votre réponse figurent dans le rapport.' : 'Le résultat ne change pas. Le client lit votre réponse.' },
    { key: 'changed', label: 'Modifier la conclusion', text: `Le contrôle est rouvert, corrigé, puis relu${associateName ? ` par ${associateName}` : ''}. Le client voit l’ancien et le nouveau résultat.` },
  ] as const

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!decision) { setMissing('Choisissez votre décision.'); return }
    if (decision === 'changed' && !instruction.trim()) { setMissing(`Dites à ${auditor} ce qu’il faut corriger.`); return }
    setMissing(null)
    if (await decide(o.id, { decision, response, instruction })) onDecided(decision)
  }

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
      <fieldset disabled={saving} className="space-y-2">
        <legend className="mb-2 text-sm font-semibold text-gray-900">Votre décision</legend>
        {options.map(({ key, label, text }) => (
          <label key={key} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${decision === key ? 'border-forest-700 ring-1 ring-forest-700' : 'border-gray-400'}`}>
            <input type="radio" name="decision" checked={decision === key} onChange={() => { setDecision(key); setMissing(null) }} className="mt-0.5 h-4 w-4 shrink-0 accent-forest-700" />
            <span className="min-w-0 text-[13px]"><span className="block font-semibold text-gray-900">{label}</span><span className="block text-gray-700">{text}</span></span>
          </label>
        ))}
      </fieldset>
      {decision === 'changed' && (
        <div>
          <label htmlFor="consigne" className="block text-sm font-semibold text-gray-900">Ce que {auditor} doit corriger</label>
          <p id="consigne-aide" className="text-[13px] text-gray-600">Le client ne lit pas ce message.</p>
          <textarea id="consigne" aria-describedby="consigne-aide" rows={3} maxLength={2000} required value={instruction} disabled={saving} onChange={(e) => setInstruction(e.target.value)} className={AREA} />
        </div>
      )}
      <div>
        <label htmlFor="reponse" className="block text-sm font-semibold text-gray-900">Votre réponse au client</label>
        <p id="reponse-aide" className="text-[13px] text-gray-600">Facultative. Le client la lira.{o.kind === 'reserve' ? ' Elle sera reprise dans le rapport.' : ''}</p>
        <textarea id="reponse" aria-describedby="reponse-aide" rows={4} maxLength={2000} value={response} disabled={saving} onChange={(e) => setResponse(e.target.value)} className={AREA} />
      </div>
      {missing && <p role="alert" className="text-[13px] font-semibold text-red-700">{missing}</p>}
      {error && <ErrorAlert message={error} />}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4">
        <p className="text-[13px] text-gray-700">{decision === 'changed' ? 'La clôture attendra la fin de cette correction.' : remaining > 0 ? `Il en restera ${remaining} à examiner.` : 'C’est la dernière à examiner.'}</p>
        <button type="submit" disabled={saving} className={`${PRIMARY_BUTTON} min-h-11 w-full sm:w-auto`}>
          {saving ? 'Enregistrement...' : decision === 'changed' ? 'Rouvrir le contrôle' : remaining > 0 ? 'Enregistrer et passer à la suivante' : 'Enregistrer'}
        </button>
      </div>
    </form>
  )
}
