import { plural } from '../../../lib/plural'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { longDate } from '../frame/missionDates'
import { actionTitle, byPriority, carGravity, coveredBy, GRAVITY_GROUPS } from './planModel'
import { ShowMore } from './ShowMore'

/** Actions d'un plan remis, en lecture seule : la même liste pour l'équipe et pour le client. */
export function DeliveredActions({ cars }: { cars: ActionPlanCAR[] }): JSX.Element {
  return (
    <div className="space-y-5">
      {GRAVITY_GROUPS.map((g) => {
        const rows = cars.filter((c) => carGravity(c) === g.value).sort(byPriority)
        if (rows.length === 0) return null
        return (
          <section key={g.value} className={CARD}>
            <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className={CARD_TITLE}>{g.title}</h2><p className="text-[13px] text-gray-700">{plural(rows.length, 'action', 'actions')}</p></div>
            <ShowMore items={rows}>
              {(car) => (
                <li key={car.id} className="py-4 text-[13px] text-gray-700 [overflow-wrap:anywhere]">
                  <h3 className="text-sm font-semibold text-gray-900">{actionTitle(car)}</h3>
                  {car.deadline && <p>Échéance conseillée : {longDate(car.deadline)}</p>}
                  <ul className="mt-1 space-y-1">{coveredBy(car).map((f, i) => <li key={i}><span className="font-semibold">{f.control_code} {f.control_name}</span>{f.description ? ` : ${f.description}` : ''}</li>)}</ul>
                </li>
              )}
            </ShowMore>
          </section>
        )
      })}
    </div>
  )
}
