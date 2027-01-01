import { useState } from 'react'
import { useToast } from '../../hooks/useToast'
import { invokeEdgeFunction } from '../../lib/invokeEdgeFunction'
import { useEdition } from '../edition/EditionContext'

interface ResendPortalInviteProps {
  missionId: string
  email: string
  name: string
  className: string
}

/** Renvoie le lien d'activation d'un contact du portail qui n'a pas encore ouvert son compte. */
export function ResendPortalInvite({ missionId, email, name, className }: ResendPortalInviteProps): JSX.Element {
  const toast = useToast()
  const { hasCapability } = useEdition()
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')

  const resend = async (): Promise<void> => {
    setState('sending')
    const res = await invokeEdgeFunction(hasCapability('supervision') ? 'invite-assujetti' : 'invite-client', { resend: true, mission_id: missionId, email })
    setState(res.ok ? 'sent' : 'idle')
    if (res.ok) toast.success(`Nouveau lien envoyé à ${email}`, { description: 'Il est valable 24 heures.' })
    else toast.error(res.status && res.error ? res.error : 'L’invitation n’est pas repartie. Réessayez dans un instant.')
  }

  return (
    <button type="button" className={className} disabled={state !== 'idle'} aria-label={`Renvoyer l’invitation à ${name}`} onClick={() => void resend()}>
      {state === 'sent' ? 'Invitation renvoyée' : state === 'sending' ? 'Envoi...' : 'Renvoyer l’invitation'}
    </button>
  )
}
