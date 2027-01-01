import { plural } from '../../../lib/plural'
import type { MissionFollowUp } from '../client-review/observationState'
import { CARD, CARD_TITLE, TEXT_LINK } from '../frame/frameStyles'
import { longDate } from '../frame/missionDates'
import type { ReviewGroup } from '../review/reviewModel'

interface AgreementCardProps {
  followUp: Pick<MissionFollowUp, 'agreement' | 'cancelled'>
  associateName: string
  associateId: string | null
  leadName: string
  isAssociate: boolean
  withClient: boolean
  /** Ce que l'associé relit, et ce que le chef de mission a validé seul. */
  groups: ReviewGroup[]
  leadOnly: number
  onOpenControls: () => void
}

/** Accord de l'associé : où il en est, et ce qui a été relu. */
export function AgreementCard({ followUp, associateName, associateId, leadName, isAssociate, withClient, groups, leadOnly, onOpenControls }: AgreementCardProps): JSX.Element {
  const { agreement, cancelled } = followUp
  const next = withClient ? 'La transmission au client sera possible ensuite.' : 'La clôture sera possible ensuite.'
  const state = agreement?.given_at ? `Donné par ${agreement.given_by === associateId ? associateName : 'l’associé alors en place'} le ${longDate(agreement.given_at)}.`
    : agreement?.requested_at ? `Demandé le ${longDate(agreement.requested_at)}. ${next}`
      : `Pas encore ${isAssociate ? 'donné' : 'demandé'}. ${next}`
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>Accord de l&rsquo;associé</h2>
      <p className="mt-1 text-[13px] text-gray-800">{state}</p>
      {agreement?.given_at && agreement.controls !== null && <p className="text-[13px] text-gray-800">{plural(agreement.controls, 'conclusion approuvée', 'conclusions approuvées')}{agreement.score === null ? '' : `, score de ${agreement.score} %`}.</p>}
      {agreement?.comment && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-gray-100 p-3 text-[13px] text-gray-900 [overflow-wrap:anywhere]">{agreement.comment}</p>}
      {cancelled?.cancelled_at && <p className="mt-2 rounded-lg border border-gold-500 bg-gold-50 p-3 text-[13px] text-gray-900">L&rsquo;accord donné le {longDate(cancelled.given_at ?? cancelled.created_at)} a été annulé le {longDate(cancelled.cancelled_at)}, après un renvoi ou un changement d&rsquo;associé.</p>}
      <h3 className="mt-4 text-[13px] font-semibold text-gray-900">{isAssociate ? 'Ce que vous relisez' : `Ce que ${associateName} relit`}</h3>
      <ul className="mt-1 divide-y divide-gray-200 text-[13px]">
        {groups.length === 0 && <li className="py-2 text-gray-700">Aucun contrôle pour l&rsquo;instant.</li>}
        {groups.map((g) => <li key={g.key} className="flex justify-between gap-3 py-2"><span className="text-gray-800">{g.title}</span><span className="shrink-0 font-semibold text-gray-900">{g.read} sur {g.entries.length}</span></li>)}
      </ul>
      {leadOnly > 0 && <p className="mt-2 text-[13px] text-gray-700">{leadOnly > 1 ? `${leadOnly} autres contrôles ont été validés` : '1 autre contrôle a été validé'} par {leadName} seul, sans écart ni risque signalé.</p>}
      <button type="button" className={`${TEXT_LINK} mt-2`} onClick={onOpenControls}>Voir les contrôles</button>
    </section>
  )
}
