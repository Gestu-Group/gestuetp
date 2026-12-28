import type { ContestResponseApi } from './useContestResponse'

/** Contestation du client en tête du contrôle : son motif, et la réponse à lui faire. */
export function ContestResponseCard({ api, readOnly }: { api: ContestResponseApi; readOnly: boolean }): JSX.Element | null {
  const { contest, error, text, setText } = api
  if (error) return <p role="alert" className="mx-6 mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-[13px] text-[#A93226]">La contestation du client n&apos;a pas pu être chargée. Rechargez la page avant de soumettre.</p>
  if (!contest) return null
  const response = readOnly ? contest.response : null
  return (
    <section className="mx-6 mt-4 rounded-lg border border-gold-500 bg-white">
      <div className="p-4">
        <h3 className="text-[13.5px] font-bold text-gray-900">
          Contesté par le client le {new Date(contest.contested_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
        </h3>
        <p className="text-[13.5px] text-gray-900 whitespace-pre-wrap break-words mt-1">{contest.reason}</p>
      </div>
      {response && (
        <div className="p-4 border-t border-gray-200">
          <p className="text-[12.5px] font-semibold text-forest-700">Réponse au client</p>
          <p className="text-[13.5px] text-gray-900 whitespace-pre-wrap break-words">{response}</p>
        </div>
      )}
      {!readOnly && (
        <div className="p-4 border-t border-gray-200">
          <label htmlFor="contest-response" className="block text-[13px] font-semibold text-gray-900">Votre réponse au client</label>
          <p id="contest-response-help" className="text-[12.5px] text-gray-600 mb-1.5">
            Obligatoire pour soumettre. Le client la lira avec le résultat, une fois votre correction relue. Dites ce qui change, ou pourquoi vous maintenez le constat.
          </p>
          <textarea id="contest-response" aria-describedby="contest-response-help" rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-gray-400 text-[13.5px]" />
        </div>
      )}
    </section>
  )
}
