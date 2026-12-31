import { useState } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { useVocab } from '../../edition/useVocab'
import { useNotificationPreferences } from '../../notifications/useNotificationPreferences'
import { useEmailPreferences } from '../../profile/useEmailPreferences'
import type { NotificationType } from '../../../types/database.types'
import { AccountCard } from './AccountCard'
import { AccountNotice } from './AccountNotice'
import { CHECK_CONNECTION } from './accountStyles'
import { PreferenceRow } from './PreferenceRow'

export function ClientNotificationsTab(): JSX.Element | null {
  const { profile } = useAuth()
  const [attempt, setAttempt] = useState(0)
  if (!profile) return null
  // Changer la clé relance les deux lectures après une panne.
  return <Preferences key={attempt} userId={profile.id} email={profile.email} onRetry={() => setAttempt((a) => a + 1)} />
}

function Preferences({ userId, email, onRetry }: { userId: string; email: string; onRetry: () => void }): JSX.Element {
  const provider = `votre ${useVocab().providerTerm}`
  const inApp = useNotificationPreferences(userId)
  const mail = useEmailPreferences(userId)
  const [failed, setFailed] = useState<string | null>(null)

  if (inApp.loading || mail.loading) return <p role="status" className="text-[13px] text-gray-600">Chargement de vos notifications</p>
  if (inApp.loadFailed || !mail.preferences) {
    return <AccountNotice tone="error" title="Vos notifications ne se chargent pas" onRetry={onRetry}>Vos choix ne sont pas modifiés. {CHECK_CONNECTION}</AccountNotice>
  }

  const types: { type: NotificationType; label: string; text: string }[] = [
    { type: 'client_review', label: 'Résultats et rapport', text: `Quand ${provider} vous transmet des résultats, répond à une observation ou vous remet le rapport.` },
    { type: 'car', label: 'Actions correctives', text: `Quand ${provider} accepte votre réponse ou demande une précision.` },
    { type: 'invitation', label: 'Échanges et relances', text: `Quand ${provider} demande un document, envoie un questionnaire, prévoit un entretien ou vous relance.` },
  ]
  const save = async (label: string, action: Promise<boolean>): Promise<void> => {
    setFailed(null)
    if (!await action) setFailed(label)
  }

  return (
    <div className="space-y-4">
      {failed && <AccountNotice tone="error" title="Votre choix n'est pas enregistré">Le réglage « {failed} » n&apos;a pas changé. {CHECK_CONNECTION}</AccountNotice>}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <AccountCard title="Dans le portail" description="Affichées dans la rubrique Notifications.">
          {types.map((t) => (
            <PreferenceRow key={t.type} label={t.label} description={t.text} enabled={inApp.isEnabled(t.type)} disabled={inApp.saving} onChange={() => void save(t.label, inApp.toggle(t.type))} />
          ))}
        </AccountCard>
        <AccountCard title="Par e-mail" description={`Envoyés à ${email}.`}>
          <PreferenceRow label="Rappels de documents à déposer" description="Quand un document demandé tarde à être déposé." enabled={mail.preferences.reminders_enabled} disabled={mail.saving} onChange={(next) => void save('Rappels de documents à déposer', mail.update({ reminders_enabled: next }))} />
          <p className="bg-gray-50 px-4 py-3 text-[13px] text-gray-600 md:px-6">Les messages de sécurité et ceux qui demandent une décision sont toujours envoyés.</p>
        </AccountCard>
      </div>
      <p className="text-[13px] text-gray-600">Vos choix sont enregistrés dès que vous les modifiez.</p>
    </div>
  )
}
