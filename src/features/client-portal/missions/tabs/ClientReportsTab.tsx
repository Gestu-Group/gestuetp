import { EmptyState } from '../../../../components/ui/EmptyState'
import { LoadingSpinner } from '../../../../components/ui/LoadingSpinner'
import { AuditHistory } from '../results/AuditHistory'
import { FinalReport } from '../results/FinalReport'
import type { ClientResultsApi } from '../results/useClientResults'
import { useDeliveredReport } from '../results/useDeliveredReport'
import type { ClientMissionDetail } from '../useClientMissionDetail'

interface Props { mission: ClientMissionDetail; results: ClientResultsApi }

export function ClientReportsTab({ mission, results }: Props): JSX.Element {
  const { report, loading, failed, refetch } = useDeliveredReport(mission.id)
  return (
    <div className="space-y-8">
      {loading ? <LoadingSpinner />
        : failed ? <EmptyState title="Le rapport n'a pas pu être chargé" description="Réessayez dans un instant." action={<button type="button" onClick={refetch} className="px-4 py-2 rounded-lg bg-forest-700 text-white text-[13px] font-semibold hover:bg-forest-900">Réessayer</button>} />
          : report ? <FinalReport mission={mission} report={report} results={results.results} />
            : <EmptyState title="Le rapport n'est pas encore disponible" description="Vous serez prévenu quand l'équipe d'audit vous le remettra, à la fin de la mission." />}
      <AuditHistory />
    </div>
  )
}
