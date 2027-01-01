import { InfoPopover } from '../../../components/ui/InfoPopover'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { plural } from '../../../lib/plural'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import type { PlanCounts } from './planModel'

/** Avancement du plan. Les nombres sont écrits : la barre ne fait que les illustrer. */
export function PlanProgressCard({ counts, onLate }: { counts: PlanCounts; onLate: () => void }): JSX.Element {
  const width = (n: number): string => `${counts.total > 0 ? (n / counts.total) * 100 : 0}%`
  return (
    <section className={`${CARD} text-[13px] text-gray-800`}>
      <div className="flex items-center justify-between gap-2"><h2 className={CARD_TITLE}>Avancement</h2><InfoPopover text="Une action est terminée quand vous avez accepté la preuve du client, ou quand vous l'avez terminée sans preuve en expliquant pourquoi." /></div>
      <p className="mt-1"><span className="text-2xl font-bold text-gray-900">{plural(counts.done, 'terminée', 'terminées')}</span> sur {plural(counts.total, 'action', 'actions')}</p>
      <span aria-hidden="true" className="mt-2 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-gray-300">
        {counts.done > 0 && <span className="bg-forest-700" style={{ width: width(counts.done) }} />}
        {counts.toExamine > 0 && <span className="bg-gold-500" style={{ width: width(counts.toExamine) }} />}
      </span>
      <p className="mt-2">{counts.toExamine} à examiner, {counts.withClient} chez le client</p>
      {counts.late > 0 && (
        <div className="mt-3 border-t border-gray-200 pt-3">
          <p className="font-semibold text-red-700">{plural(counts.late, 'action en retard', 'actions en retard')} chez le client</p>
          <button type="button" className={`${SECONDARY_BUTTON} mt-2 min-h-11 w-full`} onClick={onLate}>Voir les retards</button>
        </div>
      )}
    </section>
  )
}
