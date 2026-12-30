import { TriangleAlert } from 'lucide-react'
import { useSupportEmail } from '../auth/layout/useSupportEmail'
import { HubSection } from './HubSection'

export function HubLoading(): JSX.Element {
  return (
    <HubSection id="hub-espaces" title="Vos espaces">
      <p role="status" className="text-[14px] leading-5 text-gray-600">Chargement de vos espaces</p>
      <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex min-h-44 flex-col gap-3.5 rounded-xl border border-gray-200 bg-white p-5 motion-safe:animate-pulse">
            <span className="h-11 w-11 rounded-md bg-gray-200" />
            <span className="h-[18px] w-1/2 rounded-md bg-gray-200" />
            <span className="h-3.5 w-11/12 rounded-md bg-gray-200" />
          </div>
        ))}
      </div>
    </HubSection>
  )
}

export function HubError({ onRetry }: { onRetry: () => void }): JSX.Element {
  const email = useSupportEmail()
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white px-6 py-10 text-center">
      <span aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-amber-700"><TriangleAlert size={28} /></span>
      <h2 className="text-[18px] font-semibold leading-6 text-gray-900">Vos espaces ne se chargent pas</h2>
      <p className="max-w-[480px] text-[14px] leading-[22px] text-gray-700">
        Vos données ne sont pas en cause. Vérifiez votre accès à Internet, puis réessayez. Si le problème continue, écrivez à{' '}
        <a href={`mailto:${email}`} className="font-semibold text-forest-700 [overflow-wrap:anywhere] hover:text-forest-900">{email}</a>.
      </p>
      <button type="button" onClick={onRetry} className="min-h-11 rounded-lg bg-forest-700 px-5 text-[14px] font-semibold text-white transition-colors hover:bg-forest-900">Réessayer</button>
    </div>
  )
}
