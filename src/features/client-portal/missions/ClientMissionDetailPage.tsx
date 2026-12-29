import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useClientMissionDetail } from './useClientMissionDetail'
import { ClientMissionDashboardTab } from './tabs/ClientMissionDashboardTab'
import { ClientExchangesTab } from './tabs/ClientExchangesTab'
import { ClientResultsTab } from './tabs/ClientResultsTab'
import { ClientActionPlanTab } from './tabs/ClientActionPlanTab'
import { ClientReportsTab } from './tabs/ClientReportsTab'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { useAuth } from '../../../hooks/useAuth'
import { useClientExchanges } from './exchanges/useClientExchanges'
import { needsClient } from './plan/clientPlan'
import { useClientPlan } from './plan/useClientPlan'
import { useClientResults } from './results/useClientResults'
import { CLIENT_TABS, CLIENT_TAB_SLUGS } from '../client-constants'
import type { ClientTabKey } from '../client-constants'

export function ClientMissionDetailPage(): JSX.Element {
  const { id } = useParams<{ id: string }>()
  // Une notification peut mener à une autre mission sans quitter la page : on repart de zéro.
  return <MissionDetail key={id} id={id} />
}

function MissionDetail({ id }: { id: string | undefined }): JSX.Element {
  const navigate = useNavigate()
  const { mission, permission, loading, error } = useClientMissionDetail(id)
  const [params, setParams] = useSearchParams()
  const activeTab: ClientTabKey = CLIENT_TABS.find((t) => CLIENT_TAB_SLUGS[t.key] === params.get('onglet'))?.key ?? 'dashboard'
  const setActiveTab = (tab: ClientTabKey): void => setParams({ onglet: CLIENT_TAB_SLUGS[tab] })
  // Une seule lecture pour chaque onglet et son compteur.
  const { profile } = useAuth()
  const exchanges = useClientExchanges(mission?.id, mission?.status, profile?.id ?? null)
  const plan = useClientPlan(mission?.id, mission?.client_id)
  const results = useClientResults(mission?.id, mission?.framework_id, mission?.status === 'client_review' || mission?.status === 'closure')

  if (loading) return <LoadingSpinner />
  if (error) return <ErrorAlert message={error} />
  if (!mission) return <ErrorAlert message="Mission introuvable." />

  // approver hérite de tous les droits contributor → canContribute capture les deux
  const canContribute = permission === 'contributor' || permission === 'approver'
  const canApprove = permission === 'approver'
  // Un compteur annonce ce que la personne peut faire, comme la liste « À faire ».
  const toValidate = mission.asks_decision && canApprove ? results.results.filter((r) => r.state === 'to_validate').length : 0

  const waiting: Partial<Record<ClientTabKey, number>> = {
    exchanges: canContribute ? exchanges.toDo : 0, results: toValidate, action_plan: canContribute ? plan.cars.filter(needsClient).length : 0,
  }

  return (
    <div>
      {/* Back */}
      <button onClick={() => navigate('/client/missions')} className="text-xs text-forest-700 hover:text-forest-900 mb-3 flex items-center gap-1">
        {'\u2190'} Retour aux missions
      </button>

      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-5">
        <div className="min-w-0">
          <h1 className="text-lg font-bold [overflow-wrap:anywhere]">{mission.name}</h1>
          <div className="flex gap-x-3 gap-y-1 flex-wrap mt-1 text-[13px] text-gray-600">
            {mission.cabinet_name && <span>{mission.cabinet_name}</span>}
            {mission.framework_name && <span>{mission.framework_name}</span>}
            {mission.start_date && <span>{formatDate(mission.start_date)}{mission.end_date ? ` au ${formatDate(mission.end_date)}` : ''}</span>}
          </div>
        </div>
        <span className="text-[12px] font-medium px-2.5 py-1 rounded-full bg-forest-50 text-forest-700 shrink-0">
          {mission.status_label}
        </span>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-5 flex-wrap">
        {CLIENT_TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 rounded-lg text-[13px] font-medium border transition-colors ${
              activeTab === tab.key
                ? 'bg-forest-700 text-white border-forest-700'
                : 'bg-white text-gray-600 border-gray-300 hover:border-forest-300'
            }`}
          >
            {tab.label}{tab.key === 'exchanges' && exchanges.failed ? ' (à vérifier)' : waiting[tab.key] ? ` (${waiting[tab.key]})` : ''}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === 'dashboard' && (
        <ClientMissionDashboardTab mission={mission} permission={permission} exchanges={exchanges} plan={plan} results={results} />
      )}
      <ClientExchangesTab active={activeTab === 'exchanges'} mission={mission} data={exchanges} canContribute={canContribute} />
      {activeTab === 'results' && (
        <ClientResultsTab mission={mission} data={results} canContribute={canContribute} canApprove={canApprove} />
      )}
      {activeTab === 'action_plan' && (
        <ClientActionPlanTab mission={mission} data={plan} canContribute={canContribute} />
      )}
      {activeTab === 'reports' && (
        <ClientReportsTab mission={mission} />
      )}
    </div>
  )
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
}
