/** Changer son mot de passe : l'actuel est exigé, sauf depuis un lien reçu par e-mail. */
import type { Persona } from './harness.ts'
import type { Scenario } from './scenarios.ts'

const fn = 'set-password'
const next = { password: 'Nouveau-secret-1' }
const full = { body: { ...next, current_password: 'Ancien-secret-1' } }
const policy = { min_length: 8, history_count: 0 }
const base: Partial<Persona> = { role: 'client', tables: { platform_password_policy: policy, feature_flags: null } }

const check = 'set-password-with-token'
const open = { body: { check: true, setup_token: 'j'.repeat(43) }, anonymous: true }
const link = (more: Record<string, unknown> | null, user: Record<string, unknown> = {}): Partial<Persona> => ({
  tables: {
    password_setup_tokens: more && { user_id: 'u', purpose: 'invite', expires_at: '2999-01-01T00:00:00Z', used_at: null, ...more },
    users: { email: 'invite@example.test', is_active: true, ...user },
    platform_password_policy: policy,
  },
})
const CHECKS: Scenario[] = [
  { fn: check, label: 'invitation valable : adresse et critères', persona: link({}), call: open, want: 'retenu', text: '"valid":true,"purpose":"invite","email":"invite@example.test","policy":{"' },
  { fn: check, label: 'lien expiré', persona: link({ expires_at: '2020-01-01T00:00:00Z' }), call: open, want: 'retenu', text: '{"valid":false,"purpose":"invite"}', hides: 'invite@example.test' },
  { fn: check, label: 'lien déjà utilisé', persona: link({ purpose: 'reset', used_at: '2026-01-01T00:00:00Z' }), call: open, want: 'retenu', text: '{"valid":false,"purpose":"reset"}', hides: 'invite@example.test' },
  { fn: check, label: 'jeton inconnu', persona: link(null), call: open, want: 'retenu', text: '{"valid":false}' },
  { fn: check, label: 'compte désactivé : comme un jeton inconnu', persona: link({}, { is_active: false }), call: open, want: 'retenu', text: '{"valid":false}', hides: 'invite@example.test' },
  { fn: check, label: 'jeton mal formé', persona: link({}), call: { body: { check: true, setup_token: { x: 1 } }, anonymous: true }, want: 'retenu', text: '{"valid":false}', hides: 'invite@example.test' },
  { fn: check, label: 'base en panne : pas « lien expiré »', persona: { ...link({}), broken: ['password_setup_tokens'] }, call: open, want: 'retenu', text: 'Erreur interne' },
]

export const PASSWORDS: Scenario[] = [
  ...CHECKS,
  { fn, label: 'sans mot de passe actuel', persona: base, call: { body: next }, want: 'invalide', text: 'actuel' },
  { fn, label: 'mot de passe actuel faux', persona: { ...base, password: 'faux' }, call: full, want: 'invalide' },
  { fn, label: 'vérification en panne : rien ne change', persona: { ...base, password: 'panne' }, call: full, want: 'retenu', text: 'Vérification impossible' },
  { fn, label: 'mot de passe actuel juste : session gardée', persona: base, call: full, want: 'fait', text: '"session_kept":true', stores: 'Nouveau-secret-1' },
  { fn, label: 'repli : toutes les sessions fermées', persona: { ...base, ownUpdate: 'refusé' }, call: full, want: 'fait', text: '"session_kept":false', stores: 'Nouveau-secret-1' },
  { fn, label: "depuis un lien reçu par e-mail, sans l'actuel", persona: { ...base, emailLink: true, aal: 'aal1' }, call: { body: next }, want: 'fait' },
  { fn, label: 'e-mail de confirmation', persona: { ...base, mail: 'ok' }, call: full, want: 'fait', leaves: ['mot de passe a été changé', 'test@example.test'], stays: ['Nouveau-secret-1', 'Ancien-secret-1'] },
  { fn, label: 'messagerie en panne : le changement reste acquis', persona: { ...base, mail: 'panne' }, call: full, want: 'fait' },
]
