import { useState, type ReactNode, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { usePasswordPolicy } from '../../hooks/usePasswordPolicy'
import { checkPasswordRules, passwordMeetsPolicy } from '../../lib/passwordPolicy'
import { PasswordCriteria } from '../../components/ui/PasswordCriteria'
import { PasswordField } from '../../components/ui/PasswordField'
import { CTA_CLASS } from '../../components/vault/authFieldStyles'
import { AuthLayout } from './layout/AuthLayout'
import { AuthNotice } from './layout/AuthNotice'
import { useChangePassword } from '../profile/useChangePassword'

// Barrière de rotation : montée sous MfaGate. Si la rotation est active et le mot
// de passe expiré, l'accès est bloqué jusqu'au changement (contrôle de conformité).
const EXEMPT_PREFIXES = ['/login', '/set-password', '/unsubscribe']

function isExpired(changedAt: string | null, rotationDays: number | null): boolean {
  if (rotationDays == null) return false
  if (!changedAt) return true
  return Date.now() - new Date(changedAt).getTime() > rotationDays * 86_400_000
}

export function PasswordExpiryGate({ children }: { children: ReactNode }): JSX.Element {
  const { session, profile } = useAuth()
  const { policy, loading } = usePasswordPolicy()
  const { pathname } = useLocation()

  if (EXEMPT_PREFIXES.some((p) => pathname.startsWith(p)) || !session) return <>{children}</>
  if (loading || !profile) return <>{children}</>
  if (!isExpired(profile.password_changed_at, policy.rotation_days)) return <>{children}</>

  return <ForcedPasswordChange />
}

function ForcedPasswordChange(): JSX.Element {
  const { policy } = usePasswordPolicy()
  const { changePassword, changing, error: serverError } = useChangePassword()
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const error = formError ?? serverError

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setFormError(null)
    const ruleErrors = checkPasswordRules(password, policy)
    if (ruleErrors.length > 0) { setFormError(ruleErrors.join(' · ')); return }
    if (password !== confirm) { setFormError('Les mots de passe ne correspondent pas.'); return }

    if (!await changePassword(current, password)) return
    // Le profil (password_changed_at) est rafraîchi au rechargement → le gate se lève.
    window.location.reload()
  }

  const confirmMatches = confirm.length > 0 && password === confirm
  const canSubmit = passwordMeetsPolicy(password, policy) && confirmMatches && current !== '' && !changing

  return (
    <AuthLayout title="Mot de passe expiré" subtitle="Choisissez un nouveau mot de passe pour continuer.">
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && <AuthNotice tone="error" title={error} />}
        <PasswordField id="expired-current" label="Mot de passe actuel" value={current} onChange={setCurrent} autoComplete="current-password" disabled={changing} />
        <div>
          <PasswordField id="expired-new" label="Nouveau mot de passe" value={password} onChange={setPassword} autoComplete="new-password" disabled={changing} />
          <PasswordCriteria password={password} policy={policy} tone="light" className="mt-3" />
        </div>
        <div>
          <PasswordField id="expired-confirm" label="Confirmer le nouveau mot de passe" value={confirm} onChange={setConfirm} autoComplete="new-password" disabled={changing} />
          {confirm.length > 0 && !confirmMatches && (
            <p className="mt-2 text-[14px] text-[#9B2C20]">Les mots de passe ne correspondent pas.</p>
          )}
        </div>
        <button type="submit" disabled={!canSubmit} className={CTA_CLASS}>
          {changing ? 'Mise à jour...' : 'Enregistrer et continuer'}
        </button>
      </form>
    </AuthLayout>
  )
}
