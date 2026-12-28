import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EmptyState } from '../../../../components/ui/EmptyState'
import { LoadingSpinner } from '../../../../components/ui/LoadingSpinner'
import { useToast } from '../../../../hooks/useToast'
import { ApproveAllDialog } from '../results/ApproveAllDialog'
import { DomainScores } from '../results/DomainScores'
import { ResultExam } from '../results/ResultExam'
import { ResultsHeader } from '../results/ResultsHeader'
import { ResultsList } from '../results/ResultsList'
import { countResults, inView, isResultsView, needsExam, plural, returnedFirst, type ResultsView } from '../results/clientResults'
import { useResultDecision } from '../results/useResultDecision'
import type { ClientResultsApi } from '../results/useClientResults'
import type { ClientMissionDetail } from '../useClientMissionDetail'

interface Props {
  mission: ClientMissionDetail
  data: ClientResultsApi
  canContribute: boolean
  canApprove: boolean
}

const button = 'px-4 py-2 rounded-lg bg-forest-700 text-white text-[13px] font-semibold hover:bg-forest-900'

/** Résultats transmis au client : liste, ou un résultat ouvert (« resultat » dans l'adresse). */
export function ClientResultsTab({ mission, data, canContribute, canApprove }: Props): JSX.Element {
  const [params, setParams] = useSearchParams()
  const [confirming, setConfirming] = useState(false)
  const toast = useToast()
  const api = useResultDecision()
  const { results, loading, error, refetch } = data

  if (mission.status !== 'client_review' && mission.status !== 'closure') {
    return <EmptyState title="Les résultats ne sont pas encore disponibles" description="Vous serez prévenu dès que l'équipe d'audit vous les transmettra." />
  }
  if (loading && results.length === 0) return <LoadingSpinner />
  if (error) {
    return <EmptyState title="Les résultats n'ont pas pu être chargés" description="Vos décisions déjà envoyées sont conservées."
      action={<button type="button" onClick={refetch} className={button}>Réessayer</button>} />
  }
  if (results.length === 0) return <EmptyState title="Aucun résultat transmis" description="L'équipe d'audit n'a pas transmis de résultat pour cette mission." />

  const counts = countResults(results)
  const wanted = params.get('vue')
  const view: ResultsView = !mission.asks_decision ? 'tous'
    : isResultsView(wanted) ? wanted : counts.toValidate > 0 ? 'a-valider' : counts.contested > 0 ? 'contestes' : 'tous'
  const go = (changes: Record<string, string | null>): void => setParams((prev) => {
    const next = new URLSearchParams(prev)
    for (const [key, value] of Object.entries(changes)) { if (value === null) next.delete(key); else next.set(key, value) }
    return next
  })
  const canDecide = canApprove && mission.status === 'client_review'

  const current = results.find((r) => r.id === params.get('resultat'))
  if (current) {
    const listed = results.filter((r) => r.id === current.id || (inView(r, view) && (view !== 'a-valider' || needsExam(r))))
    const siblings = view === 'a-valider' ? listed.sort(returnedFirst) : listed
    const decided = (message: string): void => {
      toast.success(message)
      const at = siblings.findIndex((r) => r.id === current.id)
      const next = [...siblings.slice(at + 1), ...siblings.slice(0, at)].find((r) => r.state === 'to_validate')
      go({ resultat: next?.id ?? null, vue: next ? view : null })
      refetch()
    }
    return <ResultExam result={current} siblings={siblings} asksDecision={mission.asks_decision} canContribute={canContribute} canApprove={canDecide}
      api={api} onOpen={(id) => { api.clearError(); go({ resultat: id, vue: view }) }} onBack={() => { api.clearError(); go({ resultat: null }) }} onDecided={decided} />
  }

  const group = results.filter((r) => r.state === 'to_validate' && !needsExam(r))
  const approveAll = async (): Promise<void> => {
    const done = await api.approveAll(mission.id, group.map((r) => r.id))
    if (!done) return
    setConfirming(false)
    toast.success(plural(done.approved, 'résultat validé', 'résultats validés'),
      done.skipped > 0 ? { description: `${plural(done.skipped, 'résultat a', 'résultats ont')} changé entre-temps et ${done.skipped > 1 ? 'restent' : 'reste'} à examiner.` } : undefined)
    refetch()
  }

  return (
    <div className="space-y-4">
      <ResultsHeader results={results} counts={counts} asksDecision={mission.asks_decision} canApprove={canApprove} />
      <ResultsList results={results} counts={counts} view={view} asksDecision={mission.asks_decision} canApprove={canDecide}
        onView={(v) => go({ vue: v })} onOpen={(id) => go({ resultat: id, vue: view })} onApproveAll={() => { api.clearError(); setConfirming(true) }} />
      <DomainScores results={results} />
      <ApproveAllDialog open={confirming} results={group} remaining={counts.toValidate - group.length} sending={api.sending} error={api.error}
        onConfirm={() => void approveAll()} onClose={() => setConfirming(false)} />
    </div>
  )
}
