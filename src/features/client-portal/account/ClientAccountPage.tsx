import { Link, useSearchParams } from 'react-router-dom'
import { ClientProfileTab } from './ClientProfileTab'
import { ClientSecurityTab } from './ClientSecurityTab'
import { ClientNotificationsTab } from './ClientNotificationsTab'

const TABS = [
  { key: 'profil', label: 'Profil', to: '/client/compte' },
  { key: 'securite', label: 'Sécurité', to: '/client/compte?tab=securite' },
  { key: 'notifications', label: 'Notifications', to: '/client/compte?tab=notifications' },
] as const

/** « Mon compte » du portail. L'onglet est dans l'adresse (?tab=) pour pouvoir y conduire directement. */
export function ClientAccountPage(): JSX.Element {
  const [searchParams] = useSearchParams()
  const active = TABS.find((t) => t.key === searchParams.get('tab'))?.key ?? 'profil'

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-xl font-bold text-gray-900">Mon compte</h1>
      <p className="mt-1 text-[13px] text-gray-600">Vos informations, votre sécurité et vos notifications.</p>

      <nav aria-label="Rubriques du compte" className="mb-5 mt-4 flex gap-1 border-b border-gray-200">
        {TABS.map((tab) => (
          <Link
            key={tab.key}
            to={tab.to}
            replace
            aria-current={active === tab.key ? 'page' : undefined}
            className={`-mb-px flex min-h-11 items-center border-b-2 px-3 text-[13px] font-medium transition-colors ${
              active === tab.key ? 'border-forest-700 text-gray-900' : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {active === 'profil' && <ClientProfileTab />}
      {active === 'securite' && <ClientSecurityTab />}
      {active === 'notifications' && <ClientNotificationsTab />}
    </div>
  )
}
