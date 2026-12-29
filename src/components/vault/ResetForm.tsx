import type { FormEvent } from 'react'
import { AuthNotice } from '../../features/auth/layout/AuthNotice'
import { FIELD_INPUT, FIELD_LABEL, CTA_CLASS, LINK_CLASS } from './authFieldStyles'

interface ResetFormProps {
  email: string
  submitting: boolean
  /** L'appel au serveur n'a pas abouti. Un envoi d'e-mail en échec reste volontairement non signalé. */
  failed: boolean
  onEmailChange: (value: string) => void
  onSubmit: (e: FormEvent) => void
  onBack: () => void
}

export function ResetForm({ email, submitting, failed, onEmailChange, onSubmit, onBack }: ResetFormProps): JSX.Element {
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {failed && (
        <AuthNotice tone="error" title="Demande impossible pour le moment.">
          Aucun lien n&apos;a été demandé. Vérifiez votre accès à Internet, puis réessayez.
        </AuthNotice>
      )}
      <div>
        <label htmlFor="reset-email" className={FIELD_LABEL}>Adresse e-mail</label>
        <input
          id="reset-email" type="email" required value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          disabled={submitting}
          placeholder="vous@organisation.com" autoComplete="username"
          className={FIELD_INPUT}
        />
      </div>
      <button type="submit" disabled={submitting} className={CTA_CLASS}>
        {submitting ? 'Envoi en cours' : failed ? 'Réessayer' : 'Envoyer le lien'}
      </button>
      <button type="button" onClick={onBack} className={LINK_CLASS}>Retour à la connexion</button>
    </form>
  )
}

/** Réponse volontairement identique que le compte existe ou non. */
export function ResetSent({ onRetry, onBack }: { onRetry: () => void; onBack: () => void }): JSX.Element {
  return (
    <div>
      <div className="rounded-[10px] border border-gray-200 p-4 text-[14px] leading-[22px] text-gray-700">
        <p className="font-semibold text-gray-900">Vous ne voyez rien arriver&nbsp;?</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Regardez dans les courriers indésirables.</li>
          <li>Vérifiez que l&apos;adresse est bien celle de votre compte.</li>
        </ul>
        <p className="mt-2">Le lien est valable une heure.</p>
      </div>
      <div className="mt-4 flex flex-col items-start">
        <button type="button" onClick={onRetry} className={LINK_CLASS}>Corriger l&apos;adresse ou renvoyer le lien</button>
        <button type="button" onClick={onBack} className={LINK_CLASS}>Retour à la connexion</button>
      </div>
    </div>
  )
}
