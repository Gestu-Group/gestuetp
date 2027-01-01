import { useState } from 'react'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import type { MissionAction } from '../frame/nextAction'
import { NextActionCard } from '../overview/NextActionCard'
import type { MissionDetail } from '../useMissionDetail'
import { DeliveredActions } from './DeliveredActions'
import { OpenFollowUpDialog } from './OpenFollowUpDialog'
import { PlanFiles } from './PlanFiles'
import type { PlanData } from './planModel'
import { usePlanExportSource } from './usePlanExportSource'

interface PlanDeliveredProps { mission: MissionDetail; data: PlanData; next: MissionAction; canOpen: boolean; onRefetch: () => void }

/** Plan remis sans suivi : la mission est terminée, un suivi reste possible. */
export function PlanDelivered({ mission, data, next, canOpen, onRefetch }: PlanDeliveredProps): JSX.Element {
  const [opening, setOpening] = useState(false)
  const source = usePlanExportSource(mission, data.plan?.sent_at ?? null)
  return (
    <div className="space-y-5">
      <NextActionCard action={{ ...next, target: undefined }} onGo={() => undefined} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <DeliveredActions cars={data.cars} />
        <div className="space-y-5 text-[13px] text-gray-800">
          <section className={`${CARD} space-y-3`}>
            <h2 className={CARD_TITLE}>Plan remis</h2>
            <p>Il ne change plus. {mission.client.name} peut télécharger les mêmes fichiers.</p>
            <PlanFiles source={source} cars={data.cars} />
          </section>
          {canOpen && (
            <section className={CARD}>
              <h2 className={CARD_TITLE}>Le client demande un suivi ?</h2>
              <p className="mt-1">Il sera prévenu et pourra répondre à chaque action.</p>
              <button type="button" className={`${SECONDARY_BUTTON} mt-3 min-h-11 w-full`} onClick={() => setOpening(true)}>Ouvrir le suivi</button>
            </section>
          )}
        </div>
      </div>
      {opening && <OpenFollowUpDialog mission={mission} onClose={() => setOpening(false)} onOpened={onRefetch} />}
    </div>
  )
}
