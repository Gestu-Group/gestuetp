import { useState, useCallback } from 'react'
import { invokeEdgeFunction } from '../../lib/invokeEdgeFunction'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../hooks/useToast'

interface UseChangePasswordResult {
  changePassword: (currentPassword: string, newPassword: string) => Promise<boolean>
  changing: boolean
  error: string | null
}

/**
 * Change le mot de passe du compte connecté. Le serveur vérifie l'actuel et la politique de la
 * plateforme, puis ferme les autres sessions.
 */
export function useChangePassword(): UseChangePasswordResult {
  const toast = useToast()
  const [changing, setChanging] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const changePassword = useCallback(async (currentPassword: string, newPassword: string): Promise<boolean> => {
    setChanging(true)
    setError(null)
    const res = await invokeEdgeFunction<{ session_kept?: boolean }>('set-password', {
      password: newPassword, current_password: currentPassword,
    })
    setChanging(false)
    if (!res.ok) {
      setError(res.error ?? 'Impossible de changer le mot de passe.')
      return false
    }
    // Supabase a parfois dû fermer aussi cette session : mieux vaut revenir à la connexion que
    // laisser la page tomber en panne plus tard.
    if (res.data?.session_kept === false) {
      toast.success('Mot de passe changé. Reconnectez-vous.')
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
      if (signOutError) console.error('useChangePassword signOut:', signOutError.message)
    }
    return true
  }, [toast])

  return { changePassword, changing, error }
}
