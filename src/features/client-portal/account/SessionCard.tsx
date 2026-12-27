import { useState } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { supabase } from '../../../lib/supabase'
import { AccountCard } from './AccountCard'
import { AccountNotice } from './AccountNotice'
import { CHECK_CONNECTION, SECONDARY_BUTTON } from './accountStyles'

type State = 'idle' | 'busy' | 'done' | 'failed'

const formatMoment = (iso: string): string => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Connexion en cours, et fermeture des connexions ouvertes ailleurs. */
export function SessionCard(): JSX.Element {
  const { session } = useAuth()
  const [state, setState] = useState<State>('idle')
  const lastSignIn = session?.user.last_sign_in_at

  const signOutOthers = async (): Promise<void> => {
    setState('busy')
    const { error } = await supabase.auth.signOut({ scope: 'others' })
    if (error) console.error('SessionCard:', error.message)
    setState(error ? 'failed' : 'done')
  }

  return (
    <AccountCard title="Connexion en cours">
      <div className="space-y-3 px-4 py-4 md:px-6">
        {state === 'done' && <AccountNotice tone="success" title="Vos autres appareils sont déconnectés">Une page déjà ouverte ailleurs peut rester visible jusqu&apos;à une heure.</AccountNotice>}
        {state === 'failed' && <AccountNotice tone="error" title="Vos autres appareils ne sont pas déconnectés">{CHECK_CONNECTION}</AccountNotice>}
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-[13px] text-gray-600">
            {lastSignIn && <p className="text-gray-900">Dernière connexion le {formatMoment(lastSignIn)}.</p>}
            <p className="mt-0.5">Vous ne reconnaissez pas cette connexion&nbsp;? Changez votre mot de passe.</p>
          </div>
          <button type="button" onClick={() => void signOutOthers()} disabled={state === 'busy'} className={`${SECONDARY_BUTTON} shrink-0`}>
            {state === 'busy' ? 'Déconnexion...' : 'Déconnecter mes autres appareils'}
          </button>
        </div>
      </div>
    </AccountCard>
  )
}
