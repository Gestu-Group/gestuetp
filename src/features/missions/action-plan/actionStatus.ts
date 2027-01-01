import type { CARStatus } from '../../../types/database.types'

/** Étapes d'une action corrective, dans l'ordre, avec le nom et la couleur montrés à l'équipe et au régulateur. */
export const ACTION_STATUSES: readonly { value: CARStatus; label: string; color: string }[] = [
  { value: 'open', label: 'Ouverte', color: 'text-amber-700 bg-amber-50' },
  { value: 'client_responded', label: 'Réponse à examiner', color: 'text-blue-700 bg-blue-50' },
  { value: 'in_progress', label: 'À réaliser', color: 'text-amber-700 bg-amber-50' },
  { value: 'proof_submitted', label: 'Preuve à vérifier', color: 'text-blue-700 bg-blue-50' },
  { value: 'verified', label: 'Vérifiée', color: 'text-green-700 bg-green-50' },
  { value: 'closed', label: 'Clôturée', color: 'text-gray-700 bg-gray-100' },
  { value: 'delivered', label: 'Remise, sans suivi', color: 'text-gray-700 bg-gray-100' },
]

export const actionStatus = (status: string): { label: string; color: string } =>
  ACTION_STATUSES.find((s) => s.value === status) ?? { label: status, color: 'text-gray-600 bg-gray-100' }

/** Actions qui restent à terminer. */
export const PENDING_ACTION_STATUSES: CARStatus[] = ['open', 'client_responded', 'in_progress', 'proof_submitted']

/** L'équipe d'audit doit se prononcer : sur une réponse ou sur une preuve. */
export const awaitsTeam = (a: { status: string }): boolean => a.status === 'client_responded' || a.status === 'proof_submitted'
