import type { ControlCounts, DomainCounts } from '../frame/missionCounts'
import { plural } from '../../../lib/plural'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { ProgressBar } from './ProgressBar'

interface WorkProgressCardProps {
  title: string
  counts: ControlCounts
  domains: DomainCounts[]
}

function Legend({ color, n, label }: { color: string; n: number; label: string }): JSX.Element {
  return <li className="flex items-center gap-2"><span aria-hidden="true" className={`h-3 w-3 rounded-sm ${color}`} /><span><b className="font-semibold text-gray-900">{n}</b> {label}</span></li>
}

/** Avancement en nombre de contrôles, au total puis par domaine. */
export function WorkProgressCard({ title, counts, domains }: WorkProgressCardProps): JSX.Element {
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>{title}</h2>
      <p className="mb-2 mt-3 text-[13px] text-gray-700">
        <strong className="text-2xl font-bold text-gray-900">{plural(counts.evaluated, 'contrôle évalué', 'contrôles évalués')}</strong> sur {counts.total}
      </p>
      <ProgressBar counts={counts} size="h-3" />
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-gray-700">
        <Legend color="bg-forest-700" n={counts.approved} label={counts.approved > 1 ? 'validés' : 'validé'} />
        <Legend color="bg-gold-500" n={counts.toValidate} label="à valider" />
        <Legend color="bg-gray-300" n={counts.toEvaluate} label="à évaluer" />
      </ul>
      {domains.length > 1 && (
        <ul className="mt-4 divide-y divide-gray-200 border-t border-gray-200">
          {domains.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-2.5 text-[13px] sm:flex-nowrap">
              <span className="min-w-0 flex-1 font-medium text-gray-900 sm:flex-none sm:basis-2/5">{d.name}</span>
              <span className="order-last w-full sm:order-none sm:w-auto sm:flex-1"><ProgressBar counts={d} /></span>
              <span className="shrink-0 text-gray-700 sm:w-36 sm:text-right">{plural(d.evaluated, 'évalué', 'évalués')} sur {d.total}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
