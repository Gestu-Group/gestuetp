import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { recentFromPath, recordRecentFile } from '../../lib/recentFiles'

/** Retient le dossier affiché, pour le proposer sur le Hub. */
export function useRecordRecentFile(): void {
  const { pathname } = useLocation()
  const { profile } = useAuth()
  const userId = profile?.id
  const orgId = profile?.organization_id

  useEffect(() => {
    const file = recentFromPath(pathname)
    if (file && userId && orgId) recordRecentFile(userId, orgId, file)
  }, [pathname, userId, orgId])
}
