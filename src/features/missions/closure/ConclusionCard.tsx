import { Lock } from 'lucide-react'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { conclusionLabel, CONCLUSIONS, suggestConclusion } from './auditConclusion'
import type { ConclusionApi } from './useConclusion'

interface ConclusionCardProps {
  api: ConclusionApi
  suggestion: ReturnType<typeof suggestConclusion>
  closed: boolean
  readOnly: boolean
  disabled: boolean
}

export function ConclusionCard({ api, suggestion, closed, readOnly, disabled }: ConclusionCardProps): JSX.Element {
  if (readOnly) {
    return (
      <section className={`${CARD} space-y-2`}>
        <h2 className={CARD_TITLE}>Conclusion d&rsquo;audit</h2>
        <p className="text-lg font-bold text-gray-900">{conclusionLabel(api.conclusion) ?? 'Pas encore rédigée'}</p>
        {api.comment && <p className="whitespace-pre-wrap text-sm text-gray-800 [overflow-wrap:anywhere]">{api.comment}</p>}
        {closed && api.conclusion && <p className="flex items-center gap-1.5 text-[13px] text-gray-600"><Lock size={13} aria-hidden="true" /> Figée depuis la clôture.</p>}
      </section>
    )
  }
  return (
    <section className={`${CARD} space-y-4`}>
      <fieldset disabled={disabled}>
        <legend className={CARD_TITLE}>Conclusion d&rsquo;audit</legend>
        <p className="mt-1 text-[13px] text-gray-700">
          {closed ? 'La mission est clôturée sans conclusion. Vous pouvez l’enregistrer une seule fois.'
            : suggestion ? `Suggérée d’après les résultats : ${suggestion.reason}. Vous pouvez la changer.` : 'Choisissez la conclusion que lira le client.'}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {CONCLUSIONS.map(({ key, label }) => (
            <label key={key} className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-3 text-sm font-semibold text-gray-900 ${api.conclusion === key ? 'border-forest-700 bg-forest-50 ring-1 ring-forest-700' : 'border-gray-400'}`}>
              <input type="radio" name="conclusion" checked={api.conclusion === key} onChange={() => api.setConclusion(key)} className="h-4 w-4 shrink-0 accent-forest-700" />
              <span>{label}{!api.conclusion && suggestion?.key === key && <span className="block text-xs font-normal text-gray-700">Suggérée</span>}</span>
            </label>
          ))}
        </div>
        <label htmlFor="conclusion-texte" className="mt-4 block text-sm font-semibold text-gray-900">Commentaire</label>
        <p id="conclusion-aide" className="text-[13px] text-gray-600">Facultatif. Il figure dans le rapport.</p>
        <textarea id="conclusion-texte" aria-describedby="conclusion-aide" rows={5} maxLength={4000} value={api.comment ?? ''} onChange={(e) => api.setComment(e.target.value)}
          className="mt-1.5 w-full rounded-lg border border-gray-400 bg-white px-3 py-2 text-sm text-gray-900" />
      </fieldset>
    </section>
  )
}
