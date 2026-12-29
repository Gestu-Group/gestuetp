import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { INVALID_CODE, useMfa } from './useMfa'
import type { TotpEnrollment } from './useMfa'
import { MfaShell } from './MfaShell'
import { AccountReady } from './AccountReady'
import { TotpKeySetup } from './TotpKeySetup'
import { AuthNotice } from '../layout/AuthNotice'
import { AuthSteps } from '../layout/AuthSteps'
import { OtpInput } from '../../../components/ui/OtpInput'
import { CTA_CLASS } from '../../../components/vault/authFieldStyles'

const LEAVE = 'Terminer plus tard et se déconnecter'

function Step({ n, title, children }: { n: number; title: string; children?: ReactNode }): JSX.Element {
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest-100 text-[13px] font-semibold text-forest-900">{n}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold leading-6 text-gray-900">{title}</p>
        {children}
      </div>
    </li>
  )
}

interface MfaEnrollmentProps {
  /** L'étape est commencée : la barrière la garde affichée jusqu'à `onDone`. */
  onStart: () => void
  onDone: () => Promise<void>
}

/** Enregistrement obligatoire d'une application d'authentification, puis confirmation. */
export function MfaEnrollment({ onStart, onDone }: MfaEnrollmentProps): JSX.Element {
  const { busy, error, enrollTotp, verifyCode } = useMfa()
  const [enroll, setEnroll] = useState<TotpEnrollment | null>(null)
  const [failed, setFailed] = useState(false)
  const [done, setDone] = useState(false)
  const [code, setCode] = useState('')
  const [attempt, setAttempt] = useState(0)
  const started = useRef(false)
  const verifying = useRef(false)

  const prepare = useCallback(async (): Promise<void> => {
    setFailed(false)
    const next = await enrollTotp()
    if (next) setEnroll(next); else setFailed(true)
  }, [enrollTotp])

  useEffect(() => {
    if (started.current) return
    started.current = true
    onStart()
    void prepare()
  }, [onStart, prepare])

  const submit = async (theCode: string): Promise<void> => {
    if (verifying.current || !enroll || theCode.length < 6) return
    verifying.current = true
    const ok = await verifyCode(enroll.factorId, theCode)
    verifying.current = false
    if (ok) setDone(true)
    else { setCode(''); setAttempt((a) => a + 1) }
  }

  if (done) return <AccountReady onContinue={onDone} />

  if (failed) {
    return (
      <MfaShell steps={<AuthSteps current={2} />} leaveLabel={LEAVE} title="Impossible de préparer cette étape"
        subtitle="Votre mot de passe est bien enregistré. Vérifiez votre accès à Internet, puis réessayez.">
        <button type="button" onClick={() => { void prepare() }} className={CTA_CLASS}>Réessayer</button>
      </MfaShell>
    )
  }

  const onSubmit = (ev: FormEvent): void => { ev.preventDefault(); void submit(code) }

  return (
    <MfaShell steps={<AuthSteps current={2} />} leaveLabel={LEAVE} title="Protégez votre compte"
      subtitle="Un code sur votre téléphone sera demandé à chaque connexion, en plus du mot de passe.">
      <form onSubmit={onSubmit} className="space-y-6">
        {error && enroll && (
          <AuthNotice tone="error" title={error}>
            {error === INVALID_CODE && 'Attendez le prochain code dans votre application, puis saisissez-le.'}
          </AuthNotice>
        )}
        <ol className="space-y-4">
          <Step n={1} title="Installez une application d'authentification">
            <p className="text-[14px] leading-5 text-gray-700">
              Par exemple Microsoft Authenticator ou Google Authenticator. Si vous en avez déjà une, passez à la suite.
            </p>
          </Step>
          <Step n={2} title="Ajoutez votre compte dans l'application">
            <div className="mt-2">
              {enroll ? <TotpKeySetup enrollment={enroll} /> : <p role="status" className="text-[14px] text-gray-700">Préparation en cours</p>}
            </div>
          </Step>
          <Step n={3} title="Saisissez le code à 6 chiffres affiché" />
        </ol>
        <OtpInput key={attempt} value={code} onChange={setCode} onComplete={submit} disabled={busy || !enroll} invalid={!!error && !!enroll} />
        <button type="submit" disabled={busy || !enroll || code.length < 6} className={CTA_CLASS}>
          {busy && enroll ? 'Vérification...' : 'Activer et continuer'}
        </button>
      </form>
    </MfaShell>
  )
}
