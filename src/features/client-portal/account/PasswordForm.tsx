import { useState } from 'react'
import type { FormEvent } from 'react'
import { PasswordCriteria } from '../../../components/ui/PasswordCriteria'
import { PasswordField } from '../../../components/ui/PasswordField'
import { useAuth } from '../../../hooks/useAuth'
import { usePasswordPolicy } from '../../../hooks/usePasswordPolicy'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'
import { passwordMeetsPolicy } from '../../../lib/passwordPolicy'
import { useChangePassword } from '../../profile/useChangePassword'
import { AccountNotice } from './AccountNotice'
import { CHECK_CONNECTION, PRIMARY_BUTTON, QUIET_BUTTON } from './accountStyles'

type ResetState = 'idle' | 'sending' | 'sent' | 'failed'

export function PasswordForm({ onCancel, onChanged }: { onCancel: () => void; onChanged: () => void }): JSX.Element {
  const { profile } = useAuth()
  const { policy } = usePasswordPolicy()
  const { changePassword, changing, error } = useChangePassword()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [reset, setReset] = useState<ResetState>('idle')

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (await changePassword(current, next)) onChanged()
  }

  const sendResetLink = async (): Promise<void> => {
    if (!profile) return
    setReset('sending')
    const res = await invokeEdgeFunction('request-password-reset', { email: profile.email })
    if (!res.ok) console.error('PasswordForm reset:', res.error)
    setReset(res.ok ? 'sent' : 'failed')
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="max-w-md space-y-4">
      {error && <AccountNotice tone="error" title="Votre mot de passe n'est pas changé">{error}</AccountNotice>}
      <input type="hidden" name="username" autoComplete="username" value={profile?.email ?? ''} readOnly />
      <div>
        <PasswordField id="compte-mdp-actuel" label="Mot de passe actuel" value={current} onChange={setCurrent} autoComplete="current-password" disabled={changing} />
        <button type="button" onClick={() => void sendResetLink()} disabled={reset === 'sending' || reset === 'sent'} className="mt-1 min-h-10 text-[13px] font-medium text-forest-700 underline disabled:opacity-60">
          Mot de passe oublié ?
        </button>
        {reset === 'sent' && <AccountNotice tone="info" title="Consultez vos e-mails">Un lien pour choisir un nouveau mot de passe est envoyé à votre adresse de connexion.</AccountNotice>}
        {reset === 'failed' && <AccountNotice tone="error" title="Le lien n'est pas envoyé">{CHECK_CONNECTION}</AccountNotice>}
      </div>
      <PasswordField id="compte-mdp-nouveau" label="Nouveau mot de passe" value={next} onChange={setNext} autoComplete="new-password" disabled={changing} />
      <PasswordCriteria password={next} policy={policy} />
      <p className="text-[13px] text-gray-600">Vos autres appareils seront déconnectés.</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={changing || current === '' || !passwordMeetsPolicy(next, policy)} className={PRIMARY_BUTTON}>
          {changing ? 'Changement en cours...' : 'Changer le mot de passe'}
        </button>
        <button type="button" onClick={onCancel} disabled={changing} className={QUIET_BUTTON}>Annuler</button>
      </div>
    </form>
  )
}
