import { Link } from 'react-router-dom'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { resolveNotificationLink } from '../../notifications/notificationLink'
import { useNotifications } from '../../notifications/useNotifications'
import { CARD, HomeSection } from './HomeSection'

const SHOWN = 3

function dayName(iso: string): string {
  const day = new Date(iso)
  const today = new Date()
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(day.toDateString()).getTime()) / 86_400_000)
  if (days <= 0) return "Aujourd'hui"
  return days === 1 ? 'Hier' : day.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** Dernières notifications de la personne connectée. */
export function LatestNews(): JSX.Element | null {
  const { notifications, loading, error, markAsRead } = useNotifications()
  if (loading) return null
  const all = <Link to="/client/notifications" className="inline-flex min-h-10 items-center text-[13px] font-semibold text-forest-700 underline hover:text-forest-900">Tout voir</Link>
  return (
    <HomeSection id="nouveautes" title="Nouveautés" aside={notifications.length > SHOWN ? all : undefined}>
      {error ? <ErrorAlert message="Vos nouveautés ne se chargent pas. Rechargez la page." /> : notifications.length === 0 ? (
        <p className={`p-4 text-[13px] text-gray-700 ${CARD}`}>Aucune nouveauté pour le moment.</p>
      ) : (
        <ul className={`divide-y divide-gray-200 overflow-hidden ${CARD}`}>
          {notifications.slice(0, SHOWN).map((n) => (
            <li key={n.id}>
              <Link to={resolveNotificationLink(n, false) ?? '/client/notifications'} onClick={() => { if (!n.is_read) void markAsRead(n.id) }} className="block px-4 py-3 text-[13px] hover:bg-forest-50">
                <span className={`block break-words text-gray-900 ${n.is_read ? '' : 'font-semibold'}`}>{n.title}{!n.is_read && <span className="sr-only"> (non lu)</span>}</span>
                <span className="block text-gray-600">{dayName(n.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  )
}
