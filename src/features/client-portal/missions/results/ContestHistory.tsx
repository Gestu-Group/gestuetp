import { formatDate, type ClientContest } from './clientResults'

/** Contestations du client et réponses de l'équipe, de la plus ancienne à la plus récente. */
export function ContestHistory({ contests }: { contests: ClientContest[] }): JSX.Element | null {
  if (contests.length === 0) return null
  return (
    <ol className="space-y-3">
      {contests.map((c) => (
        <li key={c.id} className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="p-4">
            <p className="text-[12.5px] font-semibold text-gray-600">Votre contestation, le {formatDate(c.contested_at)}</p>
            <p className="text-[14px] text-gray-900 leading-relaxed whitespace-pre-wrap break-words">{c.reason}</p>
          </div>
          {c.response && (
            <div className="p-4 bg-forest-50 border-t border-gray-200">
              <p className="text-[12.5px] font-semibold text-forest-700">
                Réponse de l&apos;équipe d&apos;audit{c.response_at ? `, le ${formatDate(c.response_at)}` : ''}
              </p>
              <p className="text-[14px] text-gray-900 leading-relaxed whitespace-pre-wrap break-words">{c.response}</p>
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}
