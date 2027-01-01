import { pdf } from '@react-pdf/renderer'
import { ActionPlanDocument, type ActionPlanDocumentProps } from './ActionPlanDocument'

/** Télécharge le plan en PDF. À charger à la demande : react-pdf reste hors du premier chargement. */
export async function downloadActionPlan(plan: ActionPlanDocumentProps): Promise<void> {
  const blob = await pdf(<ActionPlanDocument {...plan} />).toBlob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `Plan_action_${plan.source.clientName.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 40)}.pdf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
