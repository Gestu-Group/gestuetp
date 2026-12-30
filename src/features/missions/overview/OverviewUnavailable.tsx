import { TriangleAlert } from 'lucide-react'
import { CHECK_CONNECTION, PRIMARY_BUTTON } from '../../../components/ui/buttonStyles'

export function OverviewUnavailable({ onRetry }: { onRetry: () => void }): JSX.Element {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white px-6 py-10 text-center">
      <span aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-amber-700"><TriangleAlert size={26} /></span>
      <h2 className="text-base font-semibold text-gray-900">L&rsquo;avancement des contrôles ne se charge pas</h2>
      <p className="text-[13px] text-gray-700">Vos évaluations ne sont pas en cause. {CHECK_CONNECTION}</p>
      <button type="button" className={PRIMARY_BUTTON} onClick={onRetry}>Réessayer</button>
    </div>
  )
}
