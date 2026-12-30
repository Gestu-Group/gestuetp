import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

/** Noms des rôles attribués à la personne dans son organisation. Vide tant qu'ils ne sont pas lus. */
export function useMyRoleNames(userId: string | undefined): string[] {
  const [names, setNames] = useState<string[]>([])

  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    void (async () => {
      const { data, error } = await supabase
        .from('user_platform_roles')
        .select('platform_roles(name)')
        .eq('user_id', userId)
        .abortSignal(controller.signal)
      if (controller.signal.aborted) return
      if (error) { console.error('useMyRoleNames:', error.message); return }
      // Relation vers un seul rôle, que les types maintenus à la main ne décrivent pas.
      const rows = (data ?? []) as unknown as Array<{ platform_roles: { name: string } | null }>
      setNames(rows.flatMap((r) => (r.platform_roles ? [r.platform_roles.name] : [])))
    })()
    return () => controller.abort()
  }, [userId])

  return names
}
