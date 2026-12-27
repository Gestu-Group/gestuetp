import { useAuth } from '../../../hooks/useAuth'
import { useBranding } from '../../branding/useBranding'
import { useVocab } from '../../edition/useVocab'
import { useClientMissions } from '../useClientMissions'
import { AccountCard } from './AccountCard'
import { ClientAccessCard } from './ClientAccessCard'
import { ClientProfileForm } from './ClientProfileForm'

export function ClientProfileTab(): JSX.Element | null {
  const { profile } = useAuth()
  const { branding } = useBranding()
  const provider = `votre ${useVocab().providerTerm}`
  const access = useClientMissions()
  if (!profile) return null

  const cabinets = [...new Set(access.missions.map((m) => m.cabinet_name).filter(Boolean))]
  const contact = branding?.cabinet_name ?? (cabinets.length === 1 ? cabinets[0] : provider)

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <ClientProfileForm profile={profile} description={`${provider.charAt(0).toUpperCase()}${provider.slice(1)} s'en sert pour vous joindre.`} />
      <div className="min-w-0 space-y-4">
        <AccountCard title="Adresse de connexion">
          <div className="px-4 py-4 md:px-6">
            <p className="break-all text-[14px] font-medium text-gray-900">{profile.email}</p>
            <p className="mt-1 text-[13px] text-gray-600">
              Elle sert à vous connecter et à recevoir les messages. Pour la changer, contactez {contact}.
            </p>
          </div>
        </AccountCard>
        <ClientAccessCard provider={provider} missions={access.missions} loading={access.loading} failed={access.error !== null} onRetry={() => access.refetch()} />
      </div>
    </div>
  )
}
