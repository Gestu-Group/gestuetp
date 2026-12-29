import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FullscreenLoader } from '../components/FullscreenLoader'
import { AuthLayout } from '../features/auth/layout/AuthLayout'
import { AuthSteps } from '../features/auth/layout/AuthSteps'
import { DeadLink } from '../features/auth/set-password/DeadLink'
import { NewPasswordForm } from '../features/auth/set-password/NewPasswordForm'
import { useSavePassword } from '../features/auth/set-password/useSavePassword'
import type { SaveOutcome } from '../features/auth/set-password/useSavePassword'
import { useSetupLink } from '../features/auth/set-password/useSetupLink'
import { useBranding } from '../features/branding/useBranding'

/**
 * Choix du mot de passe depuis un lien reçu par e-mail (invitation ou oubli). La validité du
 * lien est annoncée dès l'ouverture, mais il n'est consommé qu'à l'envoi : les analyseurs de
 * messagerie visitent la page avant la personne.
 */
export function SetPasswordPage(): JSX.Element {
  const navigate = useNavigate()
  const { branding, loading: brandingLoading } = useBranding()
  const { link, markDead } = useSetupLink()
  const { saving, save } = useSavePassword()
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null)

  if (link.status === 'checking' || (brandingLoading && !branding)) return <FullscreenLoader />
  if (link.status === 'dead') return <DeadLink purpose={link.purpose} />

  const { proof } = link
  const handleSubmit = async (password: string): Promise<void> => {
    setOutcome(null)
    const next = await save(proof, password)
    if (next.result === 'dead') { markDead(); return }
    if (next.result !== 'saved') { setOutcome(next); return }
    // La page de connexion dirige chaque compte vers son espace, après la double vérification.
    navigate('/login', { replace: true, state: { passwordSaved: true } })
  }

  const invited = link.purpose === 'invite'
  return (
    <AuthLayout
      steps={invited ? <AuthSteps current={1} /> : undefined}
      title={invited ? `Bienvenue ${branding ? `chez ${branding.cabinet_name}` : 'sur Gëstu'}` : link.purpose ? 'Nouveau mot de passe' : 'Votre mot de passe'}
      subtitle={invited ? 'Choisissez votre mot de passe pour activer votre compte.' : 'Choisissez le mot de passe que vous utiliserez désormais.'}
    >
      <NewPasswordForm
        email={link.email} policy={link.policy} saving={saving} outcome={outcome}
        submitLabel={invited ? 'Continuer' : 'Enregistrer et continuer'}
        onSubmit={(password) => { void handleSubmit(password) }}
      />
    </AuthLayout>
  )
}
