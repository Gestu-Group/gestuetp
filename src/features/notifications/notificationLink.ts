import type { Notification } from '../../types/database.types'
import type { MissionTab } from '../missions/missionTab'
import { CLIENT_TAB_SLUGS } from '../client-portal/client-constants'

type NotificationTarget = Pick<Notification, 'type' | 'link' | 'metadata'>

const TEAM_TABS: Partial<Record<Notification['type'], MissionTab>> = {
  submission: 'fieldwork', approval: 'fieldwork', rejection: 'fieldwork',
  client_response: 'client_review', mission_closure: 'closure', car: 'action_plan',
}

const CLIENT_TABS: Partial<Record<Notification['type'], string>> = {
  client_review: CLIENT_TAB_SLUGS.results, car: CLIENT_TAB_SLUGS.action_plan, invitation: CLIENT_TAB_SLUGS.exchanges,
}

/**
 * Adresse ouverte par une notification : l'onglet et le contrôle concernés, pas seulement la mission.
 * Le serveur enregistre le lien de la mission ; le type et les métadonnées donnent l'action, y compris
 * pour les notifications déjà reçues. Un lien qui précise déjà sa cible est gardé tel quel.
 * Le détail d'une mission est sur /controles/:id en édition Regul (capacité supervision), sur /missions/:id sinon.
 */
export function resolveNotificationLink({ type, link, metadata }: NotificationTarget, isSupervision: boolean): string | null {
  if (!link) return null
  // Un écran précis de la mission, comme sa note de cadrage, est déjà la bonne cible.
  const precise = link.includes('?') || /^\/client\/missions\/[^/]+\/./.test(link)
  if (link.startsWith('/client/missions/')) {
    const tab = CLIENT_TABS[type]
    return tab && !precise ? `${link}?onglet=${tab}` : link
  }
  if (!link.startsWith('/missions/')) return link
  const base = isSupervision ? '/controles/' + link.slice('/missions/'.length) : link
  const tab = TEAM_TABS[type]
  if (!tab || precise) return base
  const [name, target] = type === 'car' ? ['action', metadata?.action_id] : ['assessment', metadata?.assessment_id]
  return `${base}?tab=${tab}${typeof target === 'string' ? `&${name}=${target}` : ''}`
}
