import { useCallback, useEffect, useState } from 'react'
import type { EmailOtpType } from '@supabase/supabase-js'
import { useLocation } from 'react-router-dom'
import { supabase } from '../../../lib/supabase'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'
import type { PasswordPolicy } from '../../../lib/passwordPolicy'

export type LinkPurpose = 'invite' | 'reset'

/** Preuve portée par le lien. Le jeton n'est échangé qu'à l'envoi du formulaire. */
export type LinkProof =
  | { via: 'setup'; token: string }
  | { via: 'otp'; tokenHash: string; type: EmailOtpType }
  | { via: 'session' }

export type SetupLink =
  | { status: 'checking' }
  | { status: 'dead'; purpose: LinkPurpose | null }
  /** `policy` nul : critères inconnus à cet instant, le serveur les vérifie à l'enregistrement. */
  | { status: 'ready'; proof: LinkProof; purpose: LinkPurpose | null; email: string | null; policy: PasswordPolicy | null }

interface CheckResponse { valid?: boolean; purpose?: LinkPurpose; email?: string; policy?: PasswordPolicy | null }

/** Anciens liens Supabase (`?token_hash=...&type=...`), encore acceptés. */
function legacyProof(search: string): LinkProof | null {
  const params = new URLSearchParams(search)
  const tokenHash = params.get('token_hash')
  const type = params.get('type')
  // Le type vient de l'URL : Supabase refuse lui-même une valeur inconnue.
  return tokenHash && type ? { via: 'otp', tokenHash, type: type as EmailOtpType } : null
}

async function readLink(hash: string, search: string): Promise<SetupLink> {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('setup_token')
  if (token) {
    const res = await invokeEdgeFunction<CheckResponse>('set-password-with-token', { setup_token: token, check: true })
    if (!res.ok || typeof res.data?.valid !== 'boolean') {
      // Contrôle en panne : on laisse continuer, le lien et les critères sont revérifiés à l'enregistrement.
      console.error('useSetupLink:', res.error ?? 'réponse inattendue')
      return { status: 'ready', proof: { via: 'setup', token }, purpose: null, email: null, policy: null }
    }
    const { valid, purpose, email, policy } = res.data
    if (!valid) return { status: 'dead', purpose: purpose ?? null }
    return { status: 'ready', proof: { via: 'setup', token }, purpose: purpose ?? null, email: email ?? null, policy: policy ?? null }
  }
  const legacy = legacyProof(search)
  if (legacy) return { status: 'ready', proof: legacy, purpose: 'reset', email: null, policy: null }
  // Liens plus anciens encore : Supabase a déjà ouvert la session en lisant l'adresse.
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return { status: 'dead', purpose: null }
  return { status: 'ready', proof: { via: 'session' }, purpose: 'reset', email: session.user.email ?? null, policy: null }
}

export function useSetupLink(): { link: SetupLink; markDead: () => void } {
  const { hash, search } = useLocation()
  const address = `${search}${hash}`
  // Le résultat est gardé avec l'adresse lue : un autre lien ouvert dans le même onglet est revérifié.
  const [checked, setChecked] = useState<{ address: string; link: SetupLink } | null>(null)
  const link: SetupLink = checked?.address === address ? checked.link : { status: 'checking' }

  useEffect(() => {
    let cancelled = false
    readLink(hash, search)
      .catch((err: unknown): SetupLink => {
        console.error('useSetupLink:', err instanceof Error ? err.message : String(err))
        return { status: 'dead', purpose: null }
      })
      .then((next) => { if (!cancelled) setChecked({ address, link: next }) })
    return () => { cancelled = true }
  }, [address, hash, search])

  const markDead = useCallback(() => {
    setChecked((c) => c && { ...c, link: { status: 'dead', purpose: c.link.status === 'ready' ? c.link.purpose : null } })
  }, [])
  return { link, markDead }
}
