import { useState } from 'react'
import { ExternalLink, Info, X } from 'lucide-react'
import { useBranding } from './useBranding'
import { useClientMissions } from '../client-portal/useClientMissions'

/**
 * Bannière affichée sur le portail brandé (custom domain) quand l'utilisateur
 * a aussi des missions chez d'autres cabinets. Permet de basculer rapidement
 * vers le portail neutre Gestu pour voir tout son audit transverse.
 *
 * Logique :
 *   1. Visible uniquement si on est sur un custom domain (isCustomDomain && branding)
 *   2. Compte les missions de l'utilisateur dans des cabinets différents du courant
 *   3. Affiche le bandeau si > 0 missions ailleurs
 *   4. Peut être fermé pour la session (sessionStorage)
 */

const DISMISS_KEY = 'gestu:cross-cabinet-banner-dismissed'

export function CrossCabinetBanner(): JSX.Element | null {
  const { branding, isCustomDomain } = useBranding()
  // Hors marque blanche, les missions ne sont même pas lues.
  return isCustomDomain && branding ? <OtherCabinets currentCabinetId={branding.cabinet_id} /> : null
}

function OtherCabinets({ currentCabinetId }: { currentCabinetId: string }): JSX.Element | null {
  const { missions } = useClientMissions()
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try { return sessionStorage.getItem(DISMISS_KEY) === '1' } catch { return false }
  })
  const others = missions.filter((m) => m.cabinet_id !== currentCabinetId)
  const otherCount = new Set(others.map((m) => m.cabinet_id)).size
  const otherCabinets = [...new Set(others.map((m) => m.cabinet_name).filter((n): n is string => n !== null))].slice(0, 3)

  if (dismissed || otherCount === 0) return null

  const handleDismiss = (): void => {
    try { sessionStorage.setItem(DISMISS_KEY, '1') } catch { /* ignore */ }
    setDismissed(true)
  }

  return (
    <div className="bg-blue-50 border-b border-blue-200 px-4 py-2 flex items-center gap-3">
      <Info size={14} className="text-blue-700 shrink-0" />
      <div className="flex-1 min-w-0 text-[12px] text-blue-900 leading-snug">
        Vous êtes audité par <strong>{otherCount} autre{otherCount > 1 ? 's' : ''} cabinet{otherCount > 1 ? 's' : ''}</strong>
        {otherCabinets.length > 0 && <span className="text-blue-700"> ({otherCabinets.join(', ')}{otherCount > otherCabinets.length ? '...' : ''})</span>}.
        {' '}Voir toutes vos missions sur{' '}
        <a
          href="https://app.gestugroup.com/portal"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline hover:text-blue-700 inline-flex items-center gap-0.5"
        >
          le portail Gëstu <ExternalLink size={11} />
        </a>.
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Masquer"
        className="text-blue-400 hover:text-blue-700 shrink-0"
      >
        <X size={14} />
      </button>
    </div>
  )
}
