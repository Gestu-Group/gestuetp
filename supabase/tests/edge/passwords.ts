/** Changer son mot de passe : l'actuel est exigé, sauf depuis un lien reçu par e-mail. */
import type { Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

const fn = 'set-password'
const next = { password: 'Nouveau-secret-1' }
const full = { body: { ...next, current_password: 'Ancien-secret-1' } }
const policy = { min_length: 8, history_count: 0 }
const base: Partial<Persona> = { role: 'client', tables: { platform_password_policy: policy, feature_flags: null } }

export const PASSWORDS: Scenario[] = [
  { fn, label: 'sans mot de passe actuel', persona: base, call: { body: next }, want: 'invalide', text: 'actuel' },
  { fn, label: 'mot de passe actuel faux', persona: { ...base, password: 'faux' }, call: full, want: 'invalide' },
  { fn, label: 'vérification en panne : rien ne change', persona: { ...base, password: 'panne' }, call: full, want: 'retenu', text: 'Vérification impossible' },
  { fn, label: 'mot de passe actuel juste : session gardée', persona: base, call: full, want: 'fait', text: '"session_kept":true', stores: 'Nouveau-secret-1' },
  { fn, label: 'repli : toutes les sessions fermées', persona: { ...base, ownUpdate: 'refusé' }, call: full, want: 'fait', text: '"session_kept":false', stores: 'Nouveau-secret-1' },
  { fn, label: "depuis un lien reçu par e-mail, sans l'actuel", persona: { ...base, emailLink: true, aal: 'aal1' }, call: { body: next }, want: 'fait' },
  { fn, label: 'e-mail de confirmation', persona: { ...base, mail: 'ok' }, call: full, want: 'fait', leaves: ['mot de passe a été changé', 'test@example.test'], stays: ['Nouveau-secret-1', 'Ancien-secret-1'] },
  { fn, label: 'messagerie en panne : le changement reste acquis', persona: { ...base, mail: 'panne' }, call: full, want: 'fait' },
]
