import { plural } from '../../../../lib/plural'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { longDate } from '../../frame/missionDates'
import type { ControlInfo } from '../../scoping/controls/controlIndex'
import type { RecordedDecision } from './useIndependence'

const person = (p: { first_name: string; last_name: string } | null): string => (p ? `${p.first_name} ${p.last_name}` : 'une personne supprimée')

function summary(d: RecordedDecision): string {
  if (d.decision === 'keep') return 'Affectation gardée'
  if (d.decision === 'remove') return 'Retrait de la mission'
  return `${plural(d.control_ids.length, 'contrôle confié', 'contrôles confiés')} à ${person(d.replacement)}`
}

/** Décisions prises après un lien signalé. Elles ne s'effacent pas. */
export function DecisionsCard({ decisions, index }: { decisions: RecordedDecision[]; index: Map<string, ControlInfo> }): JSX.Element {
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>Décisions gardées</h2>
      {decisions.length === 0 && <p className="mt-2 text-[13px] text-gray-700">Aucune décision pour le moment.</p>}
      <ul className="mt-2 divide-y divide-gray-200 text-[13px]">
        {decisions.map((d) => (
          <li key={d.id} className="py-3 [overflow-wrap:anywhere]">
            <p className="font-semibold text-gray-900">{person(d.person)}</p>
            <p className="text-gray-700">« {d.details} »</p>
            <p className="font-medium text-gray-900">{summary(d)}</p>
            {d.decision === 'reassign' && <p className="text-gray-600">{d.control_ids.map((id) => index.get(id)?.code).filter(Boolean).join(', ')}</p>}
            {d.reason && <p className="whitespace-pre-line text-gray-700">{d.reason}</p>}
            <p className="text-gray-600">Par {person(d.decider)}, le {longDate(d.decided_at)}</p>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[13px] text-gray-600">Chaque décision est datée et conservée avec la mission.</p>
    </section>
  )
}
