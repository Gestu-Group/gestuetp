import type { CorrectiveActionEvent } from '../../../types/database.types'
import { ProofFiles } from './ProofFiles'
import type { ActionEventsState } from './useActionEvents'

const TITLES: Record<CorrectiveActionEvent['kind'], string> = {
  responded: 'Réponse du client', precision: 'Précision demandée', rejected: 'Réponse non retenue', accepted: 'Réponse acceptée',
  proof_submitted: 'Preuve envoyée par le client', proof_accepted: 'Preuve acceptée, action terminée', proof_rejected: 'Preuve insuffisante',
  closed_without_proof: 'Action terminée sans preuve',
}
/** Côté client, ses propres envois sont « les vôtres ». */
const OWN_TITLES: Partial<typeof TITLES> = { responded: 'Votre réponse envoyée', proof_submitted: 'Votre preuve envoyée' }

const formatDate = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

interface Props {
  createdAt: string
  history: ActionEventsState
  viewer: 'client' | 'team'
}

/** Tous les échanges d'une action corrective, le plus récent en premier. */
export function ActionHistory({ createdAt, history, viewer }: Props): JSX.Element {
  const line = (title: string, date: string, author: string | null): JSX.Element => (
    <>
      <p className="text-[13.5px] font-semibold text-gray-900">{title}</p>
      <p className="text-[12.5px] text-gray-600">{formatDate(date)}{author ? `, ${author}` : ''}</p>
    </>
  )
  return (
    <section className="bg-white border border-gray-200 rounded-xl p-5">
      <h3 className="text-[14px] font-bold text-gray-900 mb-3">Historique</h3>
      {history.loading && <p role="status" className="text-[13px] text-gray-600">Chargement de l&apos;historique</p>}
      {history.error && (
        <p role="alert" className="text-[13px] text-[#A93226]">
          L&apos;historique n&apos;a pas pu être chargé. <button type="button" onClick={history.retry} className="font-semibold underline">Réessayer</button>
        </p>
      )}
      {!history.loading && !history.error && (
        <ol className="space-y-4">
          {[...history.events].reverse().map((e) => (
            <li key={e.id} className="border-l-2 border-gray-200 pl-3">
              {line((viewer === 'client' && OWN_TITLES[e.kind]) || TITLES[e.kind], e.created_at, e.author_name)}
              {e.body && <p className="text-[13.5px] text-gray-700 leading-relaxed whitespace-pre-wrap break-words mt-1">{e.body}</p>}
              <ProofFiles files={e.proofs} />
              {e.target_date && <p className="text-[12.5px] text-gray-600 mt-1">Date proposée : {formatDate(e.target_date)}</p>}
              {e.delay_reason && <p className="text-[12.5px] text-gray-600 whitespace-pre-wrap break-words mt-1">Motif du délai : {e.delay_reason}</p>}
            </li>
          ))}
          <li className="border-l-2 border-gray-200 pl-3">{line('Action demandée par l\'équipe d\'audit', createdAt, null)}</li>
        </ol>
      )}
    </section>
  )
}
