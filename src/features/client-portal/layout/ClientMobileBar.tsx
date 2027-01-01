import { useEffect, useRef } from 'react'
import { Menu, X } from 'lucide-react'
import { NotificationBell } from '../../notifications/NotificationBell'
import type { UseNotificationsResult } from '../../notifications/useNotifications'
import { ClientBrand } from './ClientBrand'
import { ClientMenu } from './ClientMenu'
import { useClientSurface } from './useClientSurface'

const DESKTOP = '(min-width: 768px)'

/**
 * Barre du haut et menu du portail sur téléphone. L'élément natif `dialog` garde le focus dans
 * le menu, se ferme avec Échap et rend le focus au bouton.
 */
export function ClientMobileBar({ notifications }: { notifications: UseNotificationsResult }): JSX.Element {
  const surface = useClientSurface()
  const menuRef = useRef<HTMLDialogElement>(null)
  const close = (): void => menuRef.current?.close()

  // Écran agrandi ou téléphone tourné : un menu masqué mais ouvert bloquerait la page.
  useEffect(() => {
    const media = window.matchMedia(DESKTOP)
    const onChange = (): void => { if (media.matches) menuRef.current?.close() }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const button = `flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${surface.idle}`

  return (
    <header className={`flex shrink-0 items-center justify-between gap-3 px-4 py-2 md:hidden ${surface.background.className}`} style={surface.background.style}>
      <ClientBrand />
      <div className="flex shrink-0 items-center">
        <NotificationBell notifications={notifications} allPath="/client/notifications" buttonClass={surface.idle} />
        <button type="button" onClick={() => menuRef.current?.showModal()} aria-label="Ouvrir le menu" aria-haspopup="dialog" className={button}>
          <Menu size={20} />
        </button>
      </div>

      <dialog
        ref={menuRef}
        aria-label="Menu"
        onClick={(e) => { if (e.target === e.currentTarget) close() }}
        className={`m-0 h-dvh max-h-none w-72 max-w-[85vw] p-0 backdrop:bg-black/50 ${surface.background.className || 'bg-white'}`}
        style={surface.background.style}
      >
        <div className="flex h-full flex-col">
          <div className={`flex items-center justify-between gap-3 border-b px-4 py-2 ${surface.border}`}>
            <ClientBrand />
            <button type="button" onClick={close} aria-label="Fermer le menu" className={button}><X size={20} /></button>
          </div>
          <ClientMenu onNavigate={close} />
        </div>
      </dialog>
    </header>
  )
}
