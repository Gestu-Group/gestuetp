import { ChevronDown } from 'lucide-react'
import { useSupportEmail } from '../layout/useSupportEmail'

/** Marche à suivre quand l'application d'authentification n'est plus accessible. */
export function LostDeviceHelp(): JSX.Element {
  const email = useSupportEmail()
  return (
    <details className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-[14px] font-semibold text-forest-700 [&::-webkit-details-marker]:hidden">
        Vous n&apos;avez plus accès à votre application&nbsp;?
        <ChevronDown size={18} aria-hidden="true" className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="space-y-2 pb-3 pt-1 text-[14px] leading-[22px] text-gray-700">
        <p>
          Si vous avez changé ou perdu votre téléphone, écrivez à{' '}
          <a href={`mailto:${email}`} className="[overflow-wrap:anywhere] font-semibold text-forest-700 hover:text-forest-900">{email}</a>{' '}
          depuis l&apos;adresse de votre compte.
        </p>
        <p>
          Après vérification de votre identité, l&apos;assistance réinitialise cette étape.
          Vous la configurerez de nouveau à la prochaine connexion.
        </p>
      </div>
    </details>
  )
}
