import { Download } from 'lucide-react'
import { SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import { usePlanExport, type PlanExportSource, type PlanFormat } from './usePlanExport'

const FORMATS: readonly { value: PlanFormat; label: string }[] = [{ value: 'pdf', label: 'Télécharger en PDF' }, { value: 'excel', label: 'Télécharger en Excel' }]

export function PlanFiles({ source, cars }: { source: PlanExportSource; cars: ActionPlanCAR[] }): JSX.Element {
  const { exporting, exportPlan } = usePlanExport(source)
  return (
    <div className="flex flex-col gap-2">
      {FORMATS.map((f) => (
        <button key={f.value} type="button" className={`${SECONDARY_BUTTON} min-h-11 w-full gap-2`} disabled={exporting !== null} onClick={() => void exportPlan(cars, f.value)}>
          <Download size={16} aria-hidden="true" /> {exporting === f.value ? 'Préparation...' : f.label}
        </button>
      ))}
    </div>
  )
}
