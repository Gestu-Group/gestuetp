import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { invokeEdgeFunction } from '../lib/invokeEdgeFunction'
import { preAuthEdition } from '../lib/product'
import { useBranding } from '../features/branding/useBranding'
import { FullscreenLoader } from '../components/FullscreenLoader'
import { consumeTenantDeniedFlag } from '../lib/tenantAccess'
import { AuthLayout } from '../features/auth/layout/AuthLayout'
import { AuthNotice } from '../features/auth/layout/AuthNotice'
import { loginFailure } from '../features/auth/loginErrors'
import type { LoginFailure } from '../features/auth/loginErrors'
import { LoginForm } from '../components/vault/LoginForm'
import { ResetForm, ResetSent } from '../components/vault/ResetForm'

type Step = 'login' | 'reset' | 'sent'

/** Transmis par la page de mot de passe : demander un nouveau lien, ou confirmer l'enregistrement. */
interface LoginState { step?: 'reset'; passwordSaved?: boolean }

export function LoginPage(): JSX.Element {
  const { session, loading, signIn, profile } = useAuth()
  const { branding, loading: brandingLoading } = useBranding()
  // L'état de navigation n'est pas typé par le routeur ; seules nos pages l'écrivent.
  const from = useLocation().state as LoginState | null
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [failure, setFailure] = useState<LoginFailure | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [step, setStep] = useState<Step>(from?.step ?? 'login')
  const [resetFailed, setResetFailed] = useState(false)
  const [tenantDenied] = useState(() => consumeTenantDeniedFlag())

  // On bloque sur l'auth (session à résoudre) et sur le branding UNIQUEMENT s'il
  // est encore inconnu : quand il vient du cache, on rend l'écran brandé
  // immédiatement (revalidation en arrière-plan), sans flash de loader sombre.
  if (loading || (brandingLoading && !branding)) {
    return <FullscreenLoader />
  }

  if (session) {
    // Regul : assujetti (role=client) → portail cloisonné, staff → tableau de bord.
    // Comply : platform owner → /admin, autres → /hub.
    const target = preAuthEdition() === 'regul'
      ? (profile?.role === 'client' ? '/client' : '/')
      : (profile?.is_platform_owner ? '/admin' : '/hub')
    return <Navigate to={target} replace />
  }

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setFailure(null)
    setSubmitting(true)
    const { error: authError } = await signIn(email, password)
    if (authError) {
      const kind = loginFailure(authError)
      if (kind === 'unavailable') console.error('LoginPage:', authError.message)
      setFailure(kind)
      setSubmitting(false)
    }
  }

  const handleReset = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setResetFailed(false)
    setSubmitting(true)
    // Envoi via l'edge Resend (lien brandé), et non le SMTP natif Supabase. La réponse est
    // toujours neutre (anti-énumération) : seul un appel qui n'aboutit pas est signalé.
    const res = await invokeEdgeFunction('request-password-reset', { email: email.trim().toLowerCase() })
    setSubmitting(false)
    if (!res.ok) {
      console.error('request-password-reset:', res.error)
      setResetFailed(true)
      return
    }
    setStep('sent')
  }

  const goTo = (next: Step): void => { setStep(next); setFailure(null); setResetFailed(false) }

  if (step === 'sent') {
    return (
      <AuthLayout
        title="Consultez votre messagerie"
        subtitle={<>Si un compte correspond à <strong className="[overflow-wrap:anywhere] font-semibold text-gray-900">{email.trim()}</strong>, un lien vient d&apos;être envoyé.</>}
      >
        <ResetSent onRetry={() => goTo('reset')} onBack={() => goTo('login')} />
      </AuthLayout>
    )
  }

  if (step === 'reset') {
    return (
      <AuthLayout title="Mot de passe oublié" subtitle="Indiquez votre adresse e-mail. Nous vous enverrons un lien pour choisir un nouveau mot de passe.">
        <ResetForm
          email={email} submitting={submitting} failed={resetFailed}
          onEmailChange={setEmail} onSubmit={handleReset} onBack={() => goTo('login')}
        />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Connexion" subtitle={branding ? 'Accédez à votre espace.' : 'Accédez à votre espace de travail.'}>
      {from?.passwordSaved && !failure && !tenantDenied && (
        <AuthNotice tone="success" title="Mot de passe enregistré.">Connectez-vous avec ce nouveau mot de passe.</AuthNotice>
      )}
      {tenantDenied && !failure && (
        <AuthNotice tone="warning" title="Ce compte n'appartient pas à ce portail.">
          Connectez-vous depuis l&apos;adresse fournie par votre organisation.
        </AuthNotice>
      )}
      <LoginForm
        email={email} password={password} failure={failure} submitting={submitting}
        onEmailChange={setEmail} onPasswordChange={setPassword} onSubmit={handleSubmit}
        onForgot={() => goTo('reset')}
      />
    </AuthLayout>
  )
}
