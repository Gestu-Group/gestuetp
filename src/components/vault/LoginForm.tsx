import { useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { AuthNotice } from '../../features/auth/layout/AuthNotice'
import { LOGIN_MESSAGES } from '../../features/auth/loginErrors'
import type { LoginFailure } from '../../features/auth/loginErrors'
import { FIELD_INPUT, FIELD_LABEL, CTA_CLASS, LINK_CLASS } from './authFieldStyles'

interface LoginFormProps {
  email: string
  password: string
  failure: LoginFailure | null
  submitting: boolean
  onEmailChange: (value: string) => void
  onPasswordChange: (value: string) => void
  onSubmit: (e: FormEvent) => void
  onForgot: () => void
}

export function LoginForm({
  email, password, failure, submitting, onEmailChange, onPasswordChange, onSubmit, onForgot,
}: LoginFormProps): JSX.Element {
  const [showPassword, setShowPassword] = useState(false)
  const [capsOn, setCapsOn] = useState(false)
  const refused = failure === 'credentials'

  const trackCaps = (e: KeyboardEvent<HTMLInputElement>): void => {
    setCapsOn(e.getModifierState('CapsLock'))
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {failure && <AuthNotice tone="error" title={LOGIN_MESSAGES[failure].title}>{LOGIN_MESSAGES[failure].hint}</AuthNotice>}

      <div>
        <label htmlFor="login-email" className={FIELD_LABEL}>Adresse e-mail</label>
        <input
          id="login-email" type="email" required value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          disabled={submitting} aria-invalid={refused}
          placeholder="vous@organisation.com" autoComplete="username"
          className={FIELD_INPUT}
        />
      </div>

      <div>
        <label htmlFor="login-password" className={FIELD_LABEL}>Mot de passe</label>
        <div className="relative">
          <input
            id="login-password" type={showPassword ? 'text' : 'password'} required value={password}
            onChange={(e) => onPasswordChange(e.target.value)}
            onKeyDown={trackCaps} onKeyUp={trackCaps} onBlur={() => setCapsOn(false)}
            disabled={submitting} aria-invalid={refused} aria-describedby={capsOn ? 'login-caps' : undefined}
            autoComplete="current-password" autoCapitalize="none" spellCheck={false}
            className={`${FIELD_INPUT} pr-12`}
          />
          <button
            type="button" onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            className="absolute inset-y-0 right-0.5 flex w-11 items-center justify-center rounded-lg text-gray-600 hover:text-gray-900"
          >
            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>
        {capsOn && <p id="login-caps" role="status" className="mt-2 text-[14px] text-[#92400E]">Les majuscules sont activées.</p>}
        <div className="mt-1 flex justify-end">
          <button type="button" onClick={onForgot} className={LINK_CLASS}>Mot de passe oublié&nbsp;?</button>
        </div>
      </div>

      <button type="submit" disabled={submitting} className={CTA_CLASS}>
        {submitting && <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {submitting ? 'Connexion en cours' : failure === 'unavailable' ? 'Réessayer' : 'Se connecter'}
      </button>
    </form>
  )
}
