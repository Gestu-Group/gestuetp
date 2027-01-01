import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import { useToast } from '../../../hooks/useToast'
import { ACTION_DEADLINE_DAYS } from '../../../lib/constants'
import type { MissionActionPlan } from '../../../types/database.types'
import { CARD, CARD_TITLE } from '../frame/frameStyles'
import { RemindersCard } from './RemindersCard'
import type { PlanDraftApi } from './usePlanDraft'

interface DraftSettingsProps {
  plan: MissionActionPlan | null
  followUp: boolean
  /** Contrôle d'un régulateur : le suivi n'est pas un choix. */
  always: boolean
  draft: PlanDraftApi
}

/** Ce qui vaut pour tout le plan : suivi, échéances proposées, rappels. */
export function DraftSettings({ plan, followUp, always, draft }: DraftSettingsProps): JSX.Element {
  const toast = useToast()
  const change = async (): Promise<void> => {
    const error = await draft.setOptions({ followUp: !followUp })
    if (error) toast.info(error)
    else toast.success(followUp ? 'Le plan sera remis sans suivi' : 'Le plan sera suivi avec le client')
  }
  const from = followUp ? 'l’envoi' : 'la remise'
  return (
    <div className="space-y-5 text-[13px] text-gray-800">
      <section className={CARD}>
        <h2 className={CARD_TITLE}>Suivi</h2>
        <p className="mt-1 font-semibold text-gray-900">{followUp ? 'Avec suivi' : 'Sans suivi'}</p>
        <p>{always ? 'Le plan d’un contrôle est toujours suivi.' : followUp ? 'Le client répond à chaque action, puis envoie une preuve.' : 'Le client reçoit le plan, sans réponse ni preuve à envoyer.'}</p>
        {!always && <button type="button" className={`${SECONDARY_BUTTON} mt-3 min-h-11 w-full`} disabled={draft.busy} onClick={() => void change()}>{followUp ? 'Remettre sans suivi' : 'Suivre ce plan avec le client'}</button>}
      </section>
      <section className={CARD}>
        <h2 className={CARD_TITLE}>Échéances proposées</h2>
        <dl className="mt-1 space-y-1">
          <div className="flex justify-between gap-3"><dt>Majeure</dt><dd className="font-semibold text-gray-900">{ACTION_DEADLINE_DAYS.major} jours après {from}</dd></div>
          <div className="flex justify-between gap-3"><dt>Autre</dt><dd className="font-semibold text-gray-900">{ACTION_DEADLINE_DAYS.other} jours après {from}</dd></div>
        </dl>
        <p className="mt-2">Vous pouvez changer celle de chaque action.</p>
      </section>
      {followUp && <RemindersCard enabled={plan?.reminders ?? true} draft={draft} canChange />}
    </div>
  )
}
