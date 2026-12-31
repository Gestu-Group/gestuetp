import { describe, expect, it } from 'vitest'
import { resolveNotificationLink } from './notificationLink'

const metadata = { mission_id: 'm', assessment_id: 'a' }

describe('resolveNotificationLink', () => {
  it('ouvre le contrôle concerné côté équipe', () => {
    expect(resolveNotificationLink({ type: 'submission', link: '/missions/m', metadata }, false)).toBe('/missions/m?tab=fieldwork&assessment=a')
    expect(resolveNotificationLink({ type: 'client_response', link: '/missions/m', metadata }, true)).toBe('/controles/m?tab=client_review&assessment=a')
  })
  it('ouvre l’onglet quand aucun contrôle n’est précisé', () => {
    expect(resolveNotificationLink({ type: 'submission', link: '/missions/m', metadata: { mission_id: 'm' } }, false)).toBe('/missions/m?tab=fieldwork')
    expect(resolveNotificationLink({ type: 'mission_assigned', link: '/missions/m', metadata: {} }, false)).toBe('/missions/m')
  })
  it('ouvre le bon onglet du portail et garde un lien déjà précis', () => {
    expect(resolveNotificationLink({ type: 'client_review', link: '/client/missions/m', metadata: {} }, false)).toBe('/client/missions/m?onglet=resultats')
    expect(resolveNotificationLink({ type: 'client_review', link: '/client/missions/m?onglet=resultats&resultat=a', metadata: {} }, false)).toBe('/client/missions/m?onglet=resultats&resultat=a')
    expect(resolveNotificationLink({ type: 'car', link: '/client/missions/m', metadata: {} }, false)).toBe('/client/missions/m?onglet=plan-action')
  })
  it('ouvre la note de cadrage, côté client comme côté équipe', () => {
    expect(resolveNotificationLink({ type: 'invitation', link: '/client/missions/m/note', metadata: {} }, false)).toBe('/client/missions/m/note')
    expect(resolveNotificationLink({ type: 'client_response', link: '/missions/m?tab=scoping&sub=note', metadata: {} }, true)).toBe('/controles/m?tab=scoping&sub=note')
  })
  it('ouvre l’action corrective concernée côté équipe', () => {
    const car = { type: 'car' as const, link: '/missions/m', metadata: { mission_id: 'm', action_id: 'c' } }
    expect(resolveNotificationLink(car, false)).toBe('/missions/m?tab=action_plan&action=c')
    expect(resolveNotificationLink(car, true)).toBe('/controles/m?tab=action_plan&action=c')
  })
  it('laisse les autres liens intacts', () => {
    expect(resolveNotificationLink({ type: 'support', link: '/aide', metadata: {} }, true)).toBe('/aide')
    expect(resolveNotificationLink({ type: 'support', link: null, metadata: {} }, true)).toBeNull()
  })
})
