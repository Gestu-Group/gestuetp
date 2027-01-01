import { Flag } from 'lucide-react'
import { plural } from '../../../../lib/plural'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { HINT, TAG } from '../../scoping/formStyles'
import { AuditorSelect } from './AuditorSelect'
import type { Assignee, PriorityControl } from './planningModel'

interface PriorityBlockProps {
  controls: PriorityControl[]
  holders: Map<string, string>
  names: Map<string, string>
  people: Assignee[]
  disabled: boolean
  onAssign: (controlIds: string[], auditorId: string) => void
}

/** Contrôles reliés aux risques du cadrage : toujours visibles, en tête du programme. */
export function PriorityBlock({ controls, holders, names, people, disabled, onAssign }: PriorityBlockProps): JSX.Element {
  return (
    <section className={CARD}>
      <h2 className={`${CARD_TITLE} flex items-center gap-2`}><Flag size={18} aria-hidden="true" className="shrink-0 text-red-700" /> {plural(controls.length, 'contrôle à examiner en premier', 'contrôles à examiner en premier')}</h2>
      <p className={HINT}>{controls.length > 1 ? 'Ils sont reliés' : 'Il est relié'} aux risques du cadrage. Prévoyez-{controls.length > 1 ? 'les' : 'le'} au début des travaux.</p>
      <ul className="mt-3 space-y-2.5">
        {controls.map((c) => {
          const strong = c.level.value === 'critical' || c.level.value === 'high'
          return (
            <li key={c.id} className={`flex flex-wrap items-center gap-3 rounded-lg border border-l-4 border-gray-200 p-3 ${strong ? 'border-l-red-700' : 'border-l-gold-500'}`}>
              <div className="min-w-0 flex-1 basis-60 text-[13px]">
                <p className="font-semibold text-gray-900">{c.name} <span className={`${TAG} ml-1 items-center gap-1 ${c.level.tone}`}><Flag size={12} aria-hidden="true" /> Risque {c.level.label.toLowerCase()}</span></p>
                <p className="text-gray-600 [overflow-wrap:anywhere]">{c.code}, {c.domain}. {c.risks.join(', ')}</p>
              </div>
              <AuditorSelect label={c.name} people={people} value={holders.get(c.id) ?? null} currentName={names.get(holders.get(c.id) ?? '')} disabled={disabled} onChange={(a) => onAssign([c.id], a)} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
