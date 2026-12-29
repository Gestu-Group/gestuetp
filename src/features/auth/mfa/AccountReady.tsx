import { useEffect, useState } from 'react'
import { useDismissedTips } from '../../../hooks/useDismissedTips'
import { CTA_CLASS } from '../../../components/vault/authFieldStyles'
import { WELCOME_TIP } from '../../onboarding/welcomeTip'
import { AuthLayout } from '../layout/AuthLayout'
import { MfaLoader } from './MfaShell'

/**
 * Confirmation pour un compte existant qui remplace son application. Un nouveau compte
 * passe directement à la page de bienvenue, qui dit la même chose.
 */
export function AccountReady({ onContinue }: { onContinue: () => Promise<void> }): JSX.Element {
  const [leaving, setLeaving] = useState(false)
  const { loading, isDismissed } = useDismissedTips()
  const isNew = !loading && !isDismissed(WELCOME_TIP)

  useEffect(() => { if (isNew) void onContinue() }, [isNew, onContinue])
  if (loading || isNew) return <MfaLoader />

  return (
    <AuthLayout title="Votre compte est prêt" subtitle="À votre prochaine connexion, il vous faudra votre mot de passe et le code de votre application.">
      <div className="space-y-6">
        <div className="rounded-[10px] border border-gray-200 p-4 text-[14px] leading-[22px] text-gray-700">
          <p className="font-semibold text-gray-900">Conseil&nbsp;: ajoutez un second appareil</p>
          <p className="mt-1">
            Si vous perdez votre téléphone, vous pourrez quand même vous connecter. L&apos;ajout se fait dans Mon compte, onglet Sécurité.
          </p>
        </div>
        <button type="button" disabled={leaving} className={CTA_CLASS} onClick={() => { setLeaving(true); void onContinue() }}>
          Accéder à mon espace
        </button>
      </div>
    </AuthLayout>
  )
}
