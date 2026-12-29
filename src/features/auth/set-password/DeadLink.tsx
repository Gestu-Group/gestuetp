import { useNavigate } from 'react-router-dom'
import { CTA_CLASS, LINK_CLASS } from '../../../components/vault/authFieldStyles'
import { AuthLayout } from '../layout/AuthLayout'
import type { LinkPurpose } from './useSetupLink'

const TEXTS: Record<LinkPurpose | 'unknown', { title: string; reason: string }> = {
  invite: { title: "Cette invitation n'est plus valable", reason: 'Le lien a expiré ou a déjà servi. Une invitation est valable 24 heures.' },
  reset: { title: "Ce lien n'est plus valable", reason: 'Il a expiré ou a déjà servi. Un lien est valable une heure.' },
  unknown: { title: "Ce lien n'est pas valable", reason: "Il a expiré, a été remplacé ou n'a pas été copié en entier." },
}

export function DeadLink({ purpose }: { purpose: LinkPurpose | null }): JSX.Element {
  const navigate = useNavigate()
  const { title, reason } = TEXTS[purpose ?? 'unknown']
  return (
    <AuthLayout title={title} subtitle={reason}>
      <div>
        <p className="mb-5 text-[14px] leading-[22px] text-gray-700">
          Indiquez l&apos;adresse e-mail de votre compte&nbsp;: vous recevrez un nouveau lien, valable une heure.
        </p>
        <button type="button" onClick={() => navigate('/login', { replace: true, state: { step: 'reset' } })} className={CTA_CLASS}>
          Recevoir un nouveau lien
        </button>
        <button type="button" onClick={() => navigate('/login', { replace: true })} className={`mt-4 ${LINK_CLASS}`}>
          {purpose === 'invite' ? "J'ai déjà choisi mon mot de passe : me connecter" : 'Retour à la connexion'}
        </button>
      </div>
    </AuthLayout>
  )
}
