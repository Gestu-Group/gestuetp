import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { coveredBy } from './planModel'

const CLASSES: Record<string, string> = { major_nc: 'Non-conformité majeure', minor_nc: 'Non-conformité mineure', observation: 'Point d’attention' }

/** Écarts d'origine, tels qu'ils étaient à l'envoi du plan. */
export function CoveredFindings({ car }: { car: ActionPlanCAR }): JSX.Element {
  const findings = coveredBy(car)
  return (
    <section className={`${CARD} text-[13px] text-gray-800`}>
      <h3 className={CARD_TITLE}>{findings.length > 1 ? `${findings.length} écarts couverts` : 'Constat d’origine'}</h3>
      <ul className="divide-y divide-gray-200">
        {findings.map((f, i) => (
          <li key={i} className="space-y-1.5 py-3 [overflow-wrap:anywhere]">
            <p className="font-semibold text-gray-900">{f.control_code} {f.control_name}</p>
            <p>{CLASSES[f.classification] ?? ''}</p>
            {f.description && <p className="whitespace-pre-wrap">{f.description}</p>}
            {f.risk && <p className="whitespace-pre-wrap"><span className="font-semibold">Risque : </span>{f.risk}</p>}
            {f.recommendation && <p className="whitespace-pre-wrap"><span className="font-semibold">Recommandation : </span>{f.recommendation}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
