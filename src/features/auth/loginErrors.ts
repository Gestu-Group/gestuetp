export type LoginFailure = 'credentials' | 'too_many' | 'unavailable'

/**
 * Traduit l'échec de connexion. Un refus du serveur donne toujours le même message,
 * que le compte existe ou non ; une panne ne met jamais le mot de passe en cause.
 */
export function loginFailure(error: { status?: number }): LoginFailure {
  const status = error.status ?? 0
  if (status === 429) return 'too_many'
  if (status >= 400 && status < 500) return 'credentials'
  return 'unavailable'
}

export const LOGIN_MESSAGES: Record<LoginFailure, { title: string; hint: string }> = {
  credentials: {
    title: 'Adresse e-mail ou mot de passe incorrect.',
    hint: 'Vérifiez votre saisie, ou choisissez un nouveau mot de passe avec « Mot de passe oublié ? ».',
  },
  too_many: {
    title: 'Trop de tentatives.',
    hint: 'Patientez quelques minutes, puis réessayez.',
  },
  unavailable: {
    title: 'Connexion impossible pour le moment.',
    hint: 'Votre mot de passe n\'est pas en cause. Vérifiez votre accès à Internet, puis réessayez.',
  },
}
