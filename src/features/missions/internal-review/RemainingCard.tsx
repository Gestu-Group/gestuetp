import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { plural } from '../../../lib/plural'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import type { WorkItem } from '../fieldwork/fieldworkModel'

const SHOWN = 8

interface RemainingCardProps { toDecide: number; isAssociate: boolean; waiting: number; leadName: string; correcting: WorkItem[]; unsubmitted: WorkItem[]; onOpenReview: () => void }

/** Ce qui manque avant que tous les contrôles soient validés, et chez qui. */
export function RemainingCard({ toDecide, isAssociate, waiting, leadName, correcting, unsubmitted, onOpenReview }: RemainingCardProps): JSX.Element | null {
  const held = [...correcting.map((i) => ({ i, state: 'Renvoyé à' })), ...unsubmitted.map((i) => ({ i, state: 'À évaluer par' }))]
  if (toDecide + waiting + held.length === 0) return null
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>Contrôles restants</h2>
      <ul className="mt-2 divide-y divide-gray-200 text-[13px]">
        {toDecide > 0 && (
          <li className="flex flex-wrap items-center gap-3 py-3">
            <span className="min-w-0 flex-1 basis-40 font-semibold text-gray-900">{plural(toDecide, 'contrôle', 'contrôles')} à {isAssociate ? 'relire' : 'valider'} par vous</span>
            <button type="button" className={`${SECONDARY_BUTTON} min-h-11 w-full sm:w-auto`} onClick={onOpenReview}>{isAssociate ? 'Relire' : 'Valider'}</button>
          </li>
        )}
        {waiting > 0 && <li className="py-3 text-gray-800">{plural(waiting, 'contrôle attend', 'contrôles attendent')} {leadName}</li>}
        {held.slice(0, SHOWN).map(({ i, state }) => (
          <li key={i.controlId} className="py-3"><span className="block font-semibold text-gray-900 [overflow-wrap:anywhere]">{i.code} {i.name}</span><span className="text-gray-700">{i.auditor ? `${state} ${i.auditor}` : 'Confié à personne'}</span></li>
        ))}
        {held.length > SHOWN && <li className="py-3 text-gray-700">Et {plural(held.length - SHOWN, 'autre contrôle', 'autres contrôles')} à corriger ou à évaluer.</li>}
      </ul>
    </section>
  )
}
