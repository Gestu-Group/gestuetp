import { useCallback, useRef, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { invokeEdgeFunction } from '../../../lib/invokeEdgeFunction'
import type { EdgeResult } from '../../../lib/invokeEdgeFunction'
import type { LinkProof } from './useSetupLink'

/** `dead` : le lien ne vaut plus rien. `refused` : autre mot de passe à choisir. `unavailable` : à réessayer. */
export type SaveOutcome =
  | { result: 'saved' | 'dead' | 'unavailable' }
  | { result: 'refused'; rules: string[] }

/** Refus du serveur : un critère non respecté laisse le lien utilisable, les autres 4xx non. */
export function failedSave(res: Pick<EdgeResult, 'status' | 'rules'>): SaveOutcome {
  if (res.rules?.length) return { result: 'refused', rules: res.rules }
  return { result: res.status !== undefined && res.status < 500 && res.status !== 429 ? 'dead' : 'unavailable' }
}

/** Repart sur une session propre : le changement de mot de passe ferme les précédentes. */
async function reopenSession(email: string | null | undefined, password: string): Promise<void> {
  if (!email) return
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) console.error('useSavePassword signin:', error.message)
}

export function useSavePassword(): { saving: boolean; save: (proof: LinkProof, password: string) => Promise<SaveOutcome> } {
  const [saving, setSaving] = useState(false)
  // Un ancien lien ne s'échange qu'une fois, même si le premier mot de passe est refusé.
  const exchanged = useRef(false)

  const run = useCallback(async (proof: LinkProof, password: string): Promise<SaveOutcome> => {
    if (proof.via === 'setup') {
      const res = await invokeEdgeFunction<{ email?: string }>('set-password-with-token', { setup_token: proof.token, password })
      if (!res.ok) return failedSave(res)
      await reopenSession(res.data?.email, password)
      return { result: 'saved' }
    }
    if (proof.via === 'otp' && !exchanged.current) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: proof.tokenHash, type: proof.type })
      if (error) {
        console.error('useSavePassword verifyOtp:', error.message)
        return failedSave({ status: error.status })
      }
      exchanged.current = true
    }
    const { data: { user } } = await supabase.auth.getUser()
    const res = await invokeEdgeFunction('set-password', { password })
    if (!res.ok) return failedSave(res)
    await reopenSession(user?.email, password)
    return { result: 'saved' }
  }, [])

  const save = useCallback(async (proof: LinkProof, password: string): Promise<SaveOutcome> => {
    setSaving(true)
    try {
      return await run(proof, password)
    } catch (err) {
      console.error('useSavePassword:', err instanceof Error ? err.message : String(err))
      return { result: 'unavailable' }
    } finally { setSaving(false) }
  }, [run])

  return { saving, save }
}
