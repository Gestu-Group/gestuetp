import { Badge } from '../../../components/ui/Badge'
import { useIsRegul } from '../../edition/useIsRegul'
import { useVocab } from '../../edition/useVocab'
import type { ClientMission } from '../useClientMissions'
import { AccountCard } from './AccountCard'
import { AccountNotice } from './AccountNotice'
import { CHECK_CONNECTION } from './accountStyles'

interface ClientAccessCardProps {
  provider: string
  missions: ClientMission[]
  loading: boolean
  failed: boolean
  onRetry: () => void
}

/** Ce que la personne peut faire sur chaque mission. Lecture seule : l'équipe d'audit décide des droits. */
export function ClientAccessCard({ provider, missions, loading, failed, onRetry }: ClientAccessCardProps): JSX.Element {
  const vocab = useVocab()
  const isRegul = useIsRegul()
  const answers = 'Vous répondez et déposez des documents.'
  // Chez un régulateur, l'assujetti ne valide pas les résultats.
  const rights: Record<string, { label: string; text: string }> = {
    approver: { label: vocab.clientApproverTerm, text: isRegul ? answers : 'Vous répondez, déposez des documents, envoyez des observations et émettez des réserves.' },
    contributor: { label: vocab.clientContributorTerm, text: answers },
  }
  const readOnly = { label: vocab.clientViewerTerm, text: 'Vous consultez sans modifier.' }

  return (
    <AccountCard title="Vos accès" description={`${provider.charAt(0).toUpperCase()}${provider.slice(1)} définit ce que vous pouvez faire sur chaque mission.`}>
      {failed ? (
        <div className="p-4 md:px-6"><AccountNotice tone="error" title="Vos accès ne se chargent pas" onRetry={onRetry}>{CHECK_CONNECTION}</AccountNotice></div>
      ) : loading ? (
        <p role="status" className="px-4 py-4 text-[13px] text-gray-600 md:px-6">Chargement de vos accès</p>
      ) : missions.length === 0 ? (
        <p className="px-4 py-4 text-[13px] text-gray-600 md:px-6">Vous n&apos;êtes rattaché à aucune mission pour le moment.</p>
      ) : (
        <ul className="divide-y divide-gray-200">
          {missions.map((m) => {
            const right = rights[m.permission] ?? readOnly
            return (
              <li key={m.id} className="px-4 py-3 md:px-6">
                <p className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-gray-900">
                  <span className="min-w-0 break-words">{m.name}</span><Badge label={right.label} />
                </p>
                <p className="mt-0.5 text-[13px] text-gray-600">{right.text}</p>
              </li>
            )
          })}
        </ul>
      )}
    </AccountCard>
  )
}
