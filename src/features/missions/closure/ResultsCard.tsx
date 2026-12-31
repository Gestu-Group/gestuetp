import { InfoPopover } from '../../../components/ui/InfoPopover'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import type { LevelCounts } from './auditConclusion'

export interface DomainResult { id: string; name: string; score: number | null }

const LEVELS: { key: keyof LevelCounts; label: string }[] = [
  { key: 'c', label: 'Conformes' }, { key: 'lc', label: 'Largement conformes' }, { key: 'pc', label: 'Partiellement conformes' },
  { key: 'nc', label: 'Non conformes' }, { key: 'na', label: 'Non applicables' },
]

interface ResultsCardProps {
  title: string
  score: number | null
  levels: LevelCounts
  domains: DomainResult[]
}

export function ResultsCard({ title, score, levels, domains }: ResultsCardProps): JSX.Element {
  return (
    <section className={CARD}>
      <div className="flex items-center justify-between gap-2">
        <h2 className={CARD_TITLE}>{title}</h2>
        <InfoPopover text="Moyenne des contrôles notés : conforme 100, largement 75, partiellement 50, non conforme 0. Les contrôles non applicables ne comptent pas." />
      </div>
      <p className="mt-2 text-3xl font-bold text-gray-900">{score === null ? 'Non noté' : `${score} %`}</p>
      <p className="text-[13px] text-gray-700">de conformité</p>
      <dl className="mt-4 divide-y divide-gray-200 text-[13px]">
        {LEVELS.map(({ key, label }) => (
          <div key={key} className="flex justify-between gap-3 py-1.5"><dt className="text-gray-700">{label}</dt><dd className="font-semibold text-gray-900">{levels[key]}</dd></div>
        ))}
      </dl>
      {domains.length > 0 && (
        <>
          <h3 className="mt-4 text-[13px] font-semibold text-gray-900">Par domaine</h3>
          <ul className="mt-2 space-y-3">
            {domains.map((d) => (
              <li key={d.id} className="text-[13px]">
                <div className="flex justify-between gap-3"><span className="min-w-0 text-gray-800 [overflow-wrap:anywhere]">{d.name}</span><span className="shrink-0 font-semibold text-gray-900">{d.score === null ? 'Non noté' : `${d.score} %`}</span></div>
                <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-200"><div className="h-full bg-forest-700" style={{ width: `${d.score ?? 0}%` }} /></div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
