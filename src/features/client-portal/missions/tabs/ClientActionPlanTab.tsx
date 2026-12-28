import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EmptyState } from '../../../../components/ui/EmptyState'
import { LoadingSpinner } from '../../../../components/ui/LoadingSpinner'
import { useToast } from '../../../../hooks/useToast'
import { ActionExam } from '../plan/ActionExam'
import { ActionsList } from '../plan/ActionsList'
import { countPlan, parsePlanView, PLAN_VIEWS, type PlanView } from '../plan/clientPlan'
import { PlanHeader } from '../plan/PlanHeader'
import { usePlanExport } from '../plan/usePlanExport'
import type { ClientPlanApi } from '../plan/useClientPlan'
import type { ClientMissionDetail } from '../useClientMissionDetail'

interface Props {
  mission: ClientMissionDetail
  data: ClientPlanApi
  canContribute: boolean
}

/** Plan d'action du client : la liste, ou une action ouverte (« action » dans l'adresse). */
export function ClientActionPlanTab({ mission, data, canContribute }: Props): JSX.Element {
  const [params, setParams] = useSearchParams()
  const toast = useToast()
  const { exporting, exportPlan } = usePlanExport(mission)
  const { cars, contacts, loading, error, refetch, markSent } = data

  // Au retour à la liste, le clavier reprend au titre et non en haut de la page.
  const wasOpen = useRef(false)
  const isOpen = params.has('action')
  useEffect(() => {
    if (wasOpen.current && !isOpen) document.getElementById('plan-titre')?.focus({ preventScroll: true })
    wasOpen.current = isOpen
  }, [isOpen])

  if (loading && cars.length === 0) return <LoadingSpinner />
  if (error) {
    return <EmptyState title="Le plan d'action ne se charge pas" description="Vos envois sont enregistrées. Des actions attendent peut-être votre réponse."
      action={<button type="button" onClick={refetch} className="px-4 py-2 rounded-lg bg-forest-700 text-white text-[13px] font-semibold hover:bg-forest-900">Réessayer</button>} />
  }
  if (cars.length === 0) {
    return <EmptyState title="Le plan d'action n'est pas encore prêt" description="Il sera établi à partir des résultats de l'audit. Vous serez prévenu quand une réponse sera attendue de votre part." />
  }

  const counts = countPlan(cars)
  const view: PlanView = parsePlanView(params.get('vue')) ?? PLAN_VIEWS.find((v) => counts[v] > 0) ?? 'a-repondre'
  const go = (changes: Record<string, string | null>): void => setParams((prev) => {
    const next = new URLSearchParams(prev)
    for (const [key, value] of Object.entries(changes)) { if (value === null) next.delete(key); else next.set(key, value) }
    return next
  })

  const current = cars.find((c) => c.id === params.get('action'))
  if (current) {
    const sent = (): void => {
      toast.success(`${current.status === 'in_progress' ? 'Preuve' : 'Réponse'} envoyée à l'équipe d'audit`)
      markSent(current.id)
      go({ action: null, vue: null })
      refetch()
    }
    return <ActionExam car={current} contacts={contacts} canContribute={canContribute} onBack={() => go({ action: null })} onSent={sent} />
  }

  return (
    <div className="space-y-4">
      <PlanHeader counts={counts} canContribute={canContribute} exporting={exporting} onExport={() => void exportPlan(cars)} />
      <ActionsList cars={cars} counts={counts} view={view} canContribute={canContribute}
        onView={(v) => go({ vue: v })} onOpen={(id) => go({ action: id, vue: view })} />
    </div>
  )
}
