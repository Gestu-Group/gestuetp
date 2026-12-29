import { useState } from 'react'
import type { FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { PasswordCriteria } from '../../../components/ui/PasswordCriteria'
import { PasswordField } from '../../../components/ui/PasswordField'
import { CTA_CLASS } from '../../../components/vault/authFieldStyles'
import { passwordMeetsPolicy } from '../../../lib/passwordPolicy'
import type { PasswordPolicy } from '../../../lib/passwordPolicy'
import { AccountLine } from '../layout/AccountLine'
import { AuthNotice } from '../layout/AuthNotice'
import type { SaveOutcome } from './useSavePassword'

interface NewPasswordFormProps {
  email: string | null
  policy: PasswordPolicy | null
  submitLabel: string
  saving: boolean
  outcome: SaveOutcome | null
  onSubmit: (password: string) => void
}

/** Un seul champ : la personne se relit avec « Afficher » au lieu de le saisir deux fois. */
export function NewPasswordForm({ email, policy, submitLabel, saving, outcome, onSubmit }: NewPasswordFormProps): JSX.Element {
  const [password, setPassword] = useState('')
  const ready = policy ? passwordMeetsPolicy(password, policy) : password.length > 0

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault()
    if (ready && !saving) onSubmit(password)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {email && <AccountLine email={email} />}
      {/* Pour que le gestionnaire de mots de passe associe le bon compte. */}
      {email && <input type="email" value={email} readOnly hidden autoComplete="username" />}
      {outcome?.result === 'refused' && (
        <AuthNotice tone="error" title="Choisissez un autre mot de passe.">{outcome.rules.join('. ')}.</AuthNotice>
      )}
      {outcome?.result === 'unavailable' && (
        <AuthNotice tone="error" title="Enregistrement impossible pour le moment.">
          Votre lien reste valable. Vérifiez votre accès à Internet, puis réessayez.
        </AuthNotice>
      )}
      <div>
        <PasswordField id="new-password" label="Mot de passe" value={password} onChange={setPassword} autoComplete="new-password" disabled={saving} large />
        {policy && <PasswordCriteria password={password} policy={policy} className="mt-3 [&_li]:text-[14px]" />}
      </div>
      <button type="submit" disabled={!ready || saving} className={CTA_CLASS}>
        {saving && <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {saving ? 'Enregistrement en cours' : submitLabel}
      </button>
    </form>
  )
}
