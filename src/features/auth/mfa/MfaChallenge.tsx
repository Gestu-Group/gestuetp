import { useRef, useState, useCallback } from 'react'
import type { FormEvent } from 'react'
import { INVALID_CODE, useMfa } from './useMfa'
import { useAuth } from '../../../hooks/useAuth'
import { MfaShell } from './MfaShell'
import { OtpInput } from '../../../components/ui/OtpInput'
import { CTA_CLASS } from '../../../components/vault/authFieldStyles'
import { AuthNotice } from '../layout/AuthNotice'
import { LostDeviceHelp } from './LostDeviceHelp'

// Challenge à la connexion : l'utilisateur a déjà un ou plusieurs facteurs TOTP
// vérifiés et saisit le code de l'un d'eux pour élever la session en AAL2. Le code se soumet
// automatiquement dès les 6 chiffres saisis ; sur erreur il est vidé et refocalisé.

export function MfaChallenge(): JSX.Element {
  const { refreshMfa } = useAuth()
  const { busy, error, verifyAnyFactor } = useMfa()
  const [code, setCode] = useState('')
  const [attempt, setAttempt] = useState(0)
  const verifyingRef = useRef(false)

  const submit = useCallback(async (theCode: string): Promise<void> => {
    if (verifyingRef.current || theCode.length < 6) return
    verifyingRef.current = true
    const ok = await verifyAnyFactor(theCode)
    verifyingRef.current = false
    if (ok) await refreshMfa()
    else { setCode(''); setAttempt((a) => a + 1) }
  }, [verifyAnyFactor, refreshMfa])

  const onSubmit = (e: FormEvent): void => { e.preventDefault(); void submit(code) }

  return (
    <MfaShell title="Vérification en deux étapes" subtitle="Saisissez le code à 6 chiffres affiché dans votre application d'authentification.">
      <form onSubmit={onSubmit} className="space-y-6">
        {error && (
          <AuthNotice tone="error" title={error}>
            {error === INVALID_CODE && 'Attendez le prochain code dans votre application, puis saisissez-le.'}
          </AuthNotice>
        )}
        <OtpInput key={attempt} value={code} onChange={setCode} onComplete={submit} disabled={busy} autoFocus invalid={!!error} />
        <button type="submit" disabled={busy || code.length < 6} className={CTA_CLASS}>
          {busy ? 'Vérification...' : 'Vérifier'}
        </button>
      </form>
      <div className="mt-4"><LostDeviceHelp /></div>
    </MfaShell>
  )
}
