import type { ActionPlanCAR } from '../../../reports/generateActionPlanXLSX'
import { formatDate } from '../results/clientResults'
import { isProofBack, isSentBack } from './clientPlan'

export function Details({ title, items }: { title: string; items: { label: string; text: string | null | undefined }[] }): JSX.Element {
  return (
    <section className="bg-white border border-gray-200 rounded-xl p-5">
      <h3 className="text-[14px] font-bold text-gray-900 mb-3">{title}</h3>
      <dl className="space-y-3">
        {items.filter((i) => i.text).map((i) => (
          <div key={i.label}>
            <dt className="text-[12.5px] font-semibold text-gray-600">{i.label}</dt>
            <dd className="text-[14px] text-gray-900 leading-relaxed whitespace-pre-wrap break-words">{i.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function messageTitle(car: ActionPlanCAR): string | null {
  if (isProofBack(car)) return 'L\'équipe d\'audit attend une autre preuve'
  if (isSentBack(car)) return car.verification_status === 'rejected' ? 'Votre réponse n\'a pas été retenue' : 'L\'équipe d\'audit demande une précision'
  return car.status === 'closed' ? 'L\'équipe d\'audit a clos cette action sans demander de preuve' : null
}

/** Message de l'équipe d'audit à lire avant d'agir. */
export function TeamMessage({ car }: { car: ActionPlanCAR }): JSX.Element | null {
  const title = messageTitle(car)
  if (!title || !car.verification_comment) return null
  return (
    <section className="bg-gold-50 border border-gold-500 rounded-xl p-5">
      <h3 className="text-[14px] font-bold text-gray-900">{title}</h3>
      <p className="text-[14px] text-gray-900 leading-relaxed whitespace-pre-wrap break-words mt-1">{car.verification_comment}</p>
      {car.verified_at && <p className="text-[12.5px] text-gray-700 mt-2">Le {formatDate(car.verified_at)}</p>}
    </section>
  )
}
