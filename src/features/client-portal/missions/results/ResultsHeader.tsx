import { InfoPopover } from '../../../../components/ui/InfoPopover'
import { isPast } from '../../../missions/evidenceStatus'
import { conformityScore } from '../../../../lib/conformity'
import type { ClientMissionDetail } from '../useClientMissionDetail'
import { formatDate, isUpdated, plural, scoreBand, type ClientResult } from './clientResults'

interface Props {
  mission: ClientMissionDetail
  results: ClientResult[]
  /** La personne peut envoyer des observations. */
  canObserve: boolean
}

function guidance(mission: ClientMissionDetail, canObserve: boolean): string {
  if (!mission.asks_decision) return 'Consultez les résultats transmis par l\'équipe d\'audit.'
  if (mission.status === 'closure') return 'L\'audit est terminé. Ces résultats ne changent plus.'
  if (!canObserve) return 'Vous pouvez lire les résultats. Un contributeur ou un approbateur peut envoyer des observations pour votre organisation.'
  return 'Lisez les résultats et envoyez vos observations si un constat vous semble inexact. Vous n\'avez rien à faire si vous n\'avez pas d\'observation.'
}

export function ResultsHeader({ mission, results, canObserve }: Props): JSX.Element {
  const score = conformityScore(results.map((r) => r.level))
  const band = score === null ? null : scoreBand(score)
  const updated = results.filter(isUpdated).length
  const due = mission.observations_due_date

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4">
      <section className="bg-white border border-gray-200 rounded-xl p-5">
        <h2 className="text-[17px] font-bold text-gray-900">{plural(results.length, 'résultat transmis', 'résultats transmis')}</h2>
        <p className="text-[13.5px] text-gray-700 leading-relaxed mt-1">{guidance(mission, canObserve)}</p>
        {canObserve && due && <p className="text-[13.5px] font-semibold text-gray-900 mt-2">{isPast(due) ? `Le délai de réponse s'est terminé le ${formatDate(due)}. Vous pouvez encore écrire tant que l'audit n'est pas clôturé.` : `Vous pouvez répondre jusqu'au ${formatDate(due)}.`}</p>}
        {updated > 0 && <p className="text-[13.5px] text-forest-900 mt-2">{plural(updated, 'résultat a changé', 'résultats ont changé')} après vos observations.</p>}
      </section>

      <section className="bg-white border border-gray-200 rounded-xl p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-gray-600">Score de conformité</h3>
          <InfoPopover text="Moyenne des résultats notés : conforme 100, largement 75, partiellement 50, non conforme 0. Les non applicables ne comptent pas. C'est le même calcul que celui de l'équipe d'audit. Pendant une correction, votre score garde le dernier résultat transmis et peut donc différer du sien." />
        </div>
        <p className="text-[28px] font-bold leading-tight mt-1" style={{ color: band?.text }}>{score === null ? 'Non noté' : `${score} %`}</p>
        {band && <p className="text-[13px] font-semibold" style={{ color: band.text }}>{band.label}</p>}
      </section>
    </div>
  )
}
