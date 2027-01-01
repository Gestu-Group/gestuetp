import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell } from 'lucide-react'
import type { Notification } from '../../types/database.types'
import { useEdition } from '../edition/EditionContext'
import { resolveNotificationLink } from './notificationLink'
import { notifConfig, NOTIF_TONE } from './notificationTypeConfig'
import { timeAgo } from './timeAgo'
import type { UseNotificationsResult } from './useNotifications'

interface NotificationBellProps {
  /** Instance partagée avec le reste de la mise en page : un seul compteur. */
  notifications: UseNotificationsResult
  /** Page qui liste toutes les notifications. */
  allPath: string
  /** Couleurs du bouton, selon le fond de la barre. */
  buttonClass?: string
}

const ON_WHITE = 'text-gray-600 hover:bg-forest-50 hover:text-forest-700'

/** Cloche et dernières notifications, communes à l'équipe et à l'espace client. */
export function NotificationBell({ notifications: api, allPath, buttonClass = ON_WHITE }: NotificationBellProps): JSX.Element {
  const { notifications, unreadCount, markAsRead } = api
  const navigate = useNavigate()
  const { hasCapability } = useEdition()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    // Cast : la cible d'un clic dans la page est toujours un nœud.
    const onDown = (e: MouseEvent): void => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') { setOpen(false); buttonRef.current?.focus() } }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const openOne = async (n: Notification): Promise<void> => {
    if (!n.is_read) await markAsRead(n.id)
    setOpen(false)
    navigate(resolveNotificationLink(n, hasCapability('supervision')) ?? allPath)
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button ref={buttonRef} type="button" onClick={() => setOpen((prev) => !prev)} aria-expanded={open}
        aria-label={unreadCount === 0 ? 'Notifications' : `Notifications, ${unreadCount} non lue${unreadCount > 1 ? 's' : ''}`}
        className={`relative grid h-11 w-11 place-items-center rounded-lg transition-colors ${buttonClass}`}>
        <Bell size={20} aria-hidden="true" />
        {unreadCount > 0 && (
          <span aria-hidden="true" className="absolute right-0.5 top-0.5 min-w-[18px] rounded-full bg-error px-1 text-center text-[11px] font-bold leading-[18px] text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-4 top-16 z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 overflow-hidden rounded-xl border border-gray-200 bg-white text-gray-900 shadow-xl">
          <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
            <span className="text-[14px] font-semibold">Notifications</span>
            {unreadCount > 0 && <span className="whitespace-nowrap text-[12px] font-medium text-forest-700">{unreadCount} non lue{unreadCount > 1 ? 's' : ''}</span>}
          </div>
          {notifications.length === 0 && <p className="px-4 py-8 text-center text-[13px] text-gray-600">{api.error ?? (api.loading ? 'Chargement...' : 'Aucune notification')}</p>}
          <ul className="max-h-[min(24rem,60vh)] overflow-y-auto">
            {notifications.slice(0, 5).map((n) => <BellItem key={n.id} notif={n} onOpen={(x) => void openOne(x)} />)}
          </ul>
          <button type="button" onClick={() => { setOpen(false); navigate(allPath) }}
            className="flex min-h-11 w-full items-center justify-center border-t border-gray-200 px-4 text-[13px] font-medium text-forest-700 transition-colors hover:bg-forest-50">
            Voir toutes les notifications
          </button>
        </div>
      )}
    </div>
  )
}

function BellItem({ notif: n, onOpen }: { notif: Notification; onOpen: (n: Notification) => void }): JSX.Element {
  const cfg = notifConfig(n.type)
  return (
    <li className="border-b border-gray-100 last:border-b-0">
      <button type="button" onClick={() => onOpen(n)} className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors ${n.is_read ? 'hover:bg-gray-50' : 'bg-forest-50/40 hover:bg-forest-50'}`}>
        <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.is_read ? 'bg-gray-200' : 'bg-forest-500'}`} />
        <span className="min-w-0 flex-1">
          <span className={`line-clamp-2 text-[13px] ${n.is_read ? 'text-gray-700' : 'font-semibold text-gray-900'}`}>{!n.is_read && <span className="sr-only">Non lue : </span>}{n.title}</span>
          {n.body && <span className="mt-0.5 line-clamp-2 text-[12px] text-gray-600">{n.body}</span>}
          {/* Pastille et date sur leur propre ligne : elles ne coupent plus le titre. */}
          <span className="mt-1.5 flex items-center justify-between gap-2">
            <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${NOTIF_TONE[cfg.tone]}`}>{cfg.label}</span>
            <span className="whitespace-nowrap text-[11px] text-gray-500">{timeAgo(n.created_at)}</span>
          </span>
        </span>
      </button>
    </li>
  )
}
