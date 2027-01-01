import { plural } from '../../../../lib/plural'
import type { MissionActionPlan } from '../../../../types/database.types'
import { DeliveredActions } from '../../../missions/action-plan/DeliveredActions'
import { PlanFiles } from '../../../missions/action-plan/PlanFiles'
import { carGravity } from '../../../missions/action-plan/planModel'
import type { PlanExportSource } from '../../../missions/action-plan/usePlanExport'
import { CARD, CARD_TITLE } from '../../../missions/frame/frameStyles'
import { longDate } from '../../../missions/frame/missionDates'
import type { ActionPlanCAR } from '../../../reports/generateActionPlanXLSX'
import type { ClientMissionDetail } from '../useClientMissionDetail'

interface DeliveredPlanProps { mission: ClientMissionDetail; plan: MissionActionPlan | null; cars: ActionPlanCAR[]; source: PlanExportSource }

/** Plan remis sans suivi : le client le lit et le garde, il n'a rien à envoyer. */
export function DeliveredPlan({ mission, plan, cars, source }: DeliveredPlanProps): JSX.Element {
  const major = cars.filter((c) => carGravity(c) === 'major_nc').length
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        <section className={CARD}>
          <h2 className="text-lg font-bold text-gray-900">Votre plan d&rsquo;action</h2>
          <p className="text-sm text-gray-800">{plural(cars.length, 'action', 'actions')}{major > 0 ? `, dont ${plural(major, 'majeure', 'majeures')}. Commencez par ${major > 1 ? 'les majeures' : 'la majeure'}.` : '.'}</p>
          {plan?.sent_at && <p className="mt-1 text-[13px] text-gray-700">Remis le {longDate(plan.sent_at)}{plan.sent_by_name ? ` par ${plan.sent_by_name}` : ''}</p>}
        </section>
        <DeliveredActions cars={cars} />
      </div>
      <div className="space-y-5 text-[13px] text-gray-800">
        <section className={`${CARD} space-y-3`}><h2 className={CARD_TITLE}>Télécharger le plan</h2><PlanFiles source={source} cars={cars} /></section>
        <section className={CARD}>
          <h2 className={CARD_TITLE}>Ce qu&rsquo;il faut savoir</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-4">
            <li>Vous menez ces actions de votre côté.</li>
            <li>Vous n&rsquo;avez ni réponse ni preuve à envoyer ici.</li>
            <li>Gardez vos preuves : elles serviront au prochain audit.</li>
          </ul>
        </section>
        {mission.lead_name && <section className={CARD}><h2 className={CARD_TITLE}>Votre contact</h2><p className="mt-1 font-semibold text-gray-900">{mission.lead_name}</p><p>Chef de mission{mission.cabinet_name ? `, ${mission.cabinet_name}` : ''}</p></section>}
      </div>
    </div>
  )
}
