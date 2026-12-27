import { useState } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { useEmailPreferences } from '../../profile/useEmailPreferences'
import { AccountCard } from './AccountCard'
import { AccountNotice } from './AccountNotice'
import { CHECK_CONNECTION } from './accountStyles'
import { PreferenceRow } from './PreferenceRow'

export function ClientNotificationsTab(): JSX.Element | null {
  const { profile } = useAuth()
  const [attempt, setAttempt] = useState(0)
  if (!profile) return null
  // Changer la clé relance la lecture après une panne.
  return <Preferences key={attempt} userId={profile.id} email={profile.email} onRetry={() => setAttempt((a) => a + 1)} />
}

function Preferences({ userId, email, onRetry }: { userId: string; email: string; onRetry: () => void }): JSX.Element {
  const { preferences, loading, saving, update } = useEmailPreferences(userId)
  const [failed, setFailed] = useState(false)

  if (loading) return <p role="status" className="text-[13px] text-gray-600">Chargement de vos notifications</p>
  if (!preferences) {
    return <AccountNotice tone="error" title="Vos notifications ne se chargent pas" onRetry={onRetry}>Vos choix ne sont pas modifiés. {CHECK_CONNECTION}</AccountNotice>
  }

  const save = async (next: boolean): Promise<void> => {
    setFailed(false)
    if (!await update({ reminders_enabled: next })) setFailed(true)
  }

  return (
    <div className="space-y-4">
      {failed && <AccountNotice tone="error" title="Votre choix n'est pas enregistré">{CHECK_CONNECTION}</AccountNotice>}
      <AccountCard title="Par e-mail" description={`Envoyés à ${email}.`}>
        <PreferenceRow label="Rappels de documents à déposer" description="Quand un document demandé tarde à être déposé." enabled={preferences.reminders_enabled} disabled={saving} onChange={(next) => void save(next)} />
        <p className="bg-gray-50 px-4 py-3 text-[13px] text-gray-600 md:px-6">Les messages de sécurité et ceux qui demandent une décision sont toujours envoyés.</p>
      </AccountCard>
      <p className="text-[13px] text-gray-600">Vos choix sont enregistrés dès que vous les modifiez.</p>
    </div>
  )
}
