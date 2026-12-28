import { InfoPopover } from '../../../components/ui/InfoPopover'
import { isActionDone, isActionLate } from './actionState'
import { awaitsTeam } from './actionStatus'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'

interface KPI { label: string; info: string; color: string; bg: string; test: (car: ActionPlanCAR) => boolean }

const KPIS: KPI[] = [
  { label: 'Total', info: 'Toutes les actions correctives du plan.', color: 'text-gray-900', bg: 'bg-white border-gray-200', test: () => true },
  { label: 'Réponse attendue', info: 'Le client doit encore proposer une action, ou compléter sa réponse.', color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', test: (c) => c.status === 'open' },
  { label: 'À traiter', info: 'Le chef de mission ou l\'associé doit se prononcer sur une réponse ou sur une preuve.', color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200', test: awaitsTeam },
  { label: 'À réaliser', info: 'Le plan est accepté. Le client réalise l\'action, puis envoie sa preuve.', color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', test: (c) => c.status === 'in_progress' },
  { label: 'Terminées', info: 'Preuve acceptée, ou action close par l\'équipe d\'audit.', color: 'text-green-700', bg: 'bg-green-50 border-green-200', test: isActionDone },
  { label: 'En retard', info: 'Actions non terminées dont la date est dépassée. Une date plus tardive compte une fois le plan accepté.', color: 'text-red-700', bg: 'bg-red-50 border-red-300', test: isActionLate },
]

export function ActionPlanKPIs({ cars }: { cars: ActionPlanCAR[] }): JSX.Element {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
      {KPIS.map((k) => (
        <div key={k.label} className={`rounded-xl border p-4 text-center ${k.bg}`}>
          <p className={`text-3xl font-bold ${k.color}`}>{cars.filter(k.test).length}</p>
          <div className="flex items-center justify-center gap-1 text-[12px] font-medium text-gray-600 mt-1">{k.label} <InfoPopover text={k.info} /></div>
        </div>
      ))}
    </div>
  )
}
