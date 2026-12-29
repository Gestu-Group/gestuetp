export const CLIENT_TABS = [
  { key: 'dashboard', label: 'Tableau de bord' },
  { key: 'exchanges', label: '\u00c9changes' },
  { key: 'results', label: 'R\u00e9sultats' },
  { key: 'action_plan', label: 'Plan d\u2019action' },
  { key: 'reports', label: 'Rapports' },
] as const

export type ClientTabKey = typeof CLIENT_TABS[number]['key']

/** Nom de chaque onglet dans l'adresse ; « resultats » est repris par les e-mails (client-approvers.ts). */
export const CLIENT_TAB_SLUGS: Record<ClientTabKey, string> = {
  dashboard: 'tableau-de-bord', exchanges: 'echanges', results: 'resultats', action_plan: 'plan-action', reports: 'rapports',
}

export const PERMISSION_LABELS: Record<string, string> = {
  approver: 'Approbateur',
  contributor: 'Contributeur',
  viewer: 'Lecteur',
}
