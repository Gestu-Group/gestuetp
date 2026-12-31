import { useSearchParams } from 'react-router-dom'
import { EmptyState } from '../../../../components/ui/EmptyState'
import { LoadingSpinner } from '../../../../components/ui/LoadingSpinner'
import { useToast } from '../../../../hooks/useToast'
import { DomainScores } from '../results/DomainScores'
import { ResultExam } from '../results/ResultExam'
import { ResultsHeader } from '../results/ResultsHeader'
import { ResultsList } from '../results/ResultsList'
import { inView, isResultsView, type ResultsView } from '../results/clientResults'
import type { ClientResultsApi } from '../results/useClientResults'
import type { ClientMissionDetail } from '../useClientMissionDetail'

interface Props {
  mission: ClientMissionDetail
  data: ClientResultsApi
  canContribute: boolean
  canApprove: boolean
}

/** Résultats transmis au client : liste, ou un résultat ouvert (« resultat » dans l'adresse). */
export function ClientResultsTab({ mission, data, canContribute, canApprove }: Props): JSX.Element {
  const [params, setParams] = useSearchParams()
  const toast = useToast()
  const { results, loading, error, refetch } = data

  if (mission.status !== 'client_review' && mission.status !== 'closure') {
    return <EmptyState title="Les résultats ne sont pas encore disponibles" description="Vous serez prévenu dès que l'équipe d'audit vous les transmettra." />
  }
  if (loading && results.length === 0) return <LoadingSpinner />
  if (error) {
    return <EmptyState title="Les résultats n'ont pas pu être chargés" description="Vos observations déjà envoyées sont conservées."
      action={<button type="button" onClick={refetch} className="px-4 py-2 rounded-lg bg-forest-700 text-white text-[13px] font-semibold hover:bg-forest-900">Réessayer</button>} />
  }
  if (results.length === 0) return <EmptyState title="Aucun résultat transmis" description="L'équipe d'audit n'a pas transmis de résultat pour cette mission." />

  const wanted = params.get('vue')
  const view: ResultsView = isResultsView(wanted) ? wanted : 'tous'
  const go = (changes: Record<string, string | null>): void => setParams((prev) => {
    const next = new URLSearchParams(prev)
    for (const [key, value] of Object.entries(changes)) { if (value === null) next.delete(key); else next.set(key, value) }
    return next
  })

  const current = results.find((r) => r.id === params.get('resultat'))
  if (current) {
    return <ResultExam mission={mission} result={current} siblings={results.filter((r) => r.id === current.id || inView(r, view))} canContribute={canContribute} canApprove={canApprove}
      onOpen={(id) => go({ resultat: id, vue: view })} onBack={() => go({ resultat: null })} onSent={() => { toast.success('Observation envoyée'); refetch() }} />
  }
  return (
    <div className="space-y-4">
      <ResultsHeader mission={mission} results={results} canObserve={canContribute && mission.asks_decision && mission.status === 'client_review'} />
      <ResultsList results={results} view={view} onView={(v) => go({ vue: v })} onOpen={(id) => go({ resultat: id, vue: view })} />
      <DomainScores results={results} />
    </div>
  )
}
