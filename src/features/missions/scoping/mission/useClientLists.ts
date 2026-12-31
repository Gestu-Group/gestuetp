import { useCallback, useEffect, useState } from 'react'
import { fetchEngagementContext } from '../../../clients/engagementContext'
import type { MissionDetail } from '../../useMissionDetail'
import { clientListsOf, type ClientLists } from './scopeDraft'

/** Entités, sites et systèmes déjà connus du client. Null pendant la lecture. */
export function useClientLists({ cabinet_id, client_id, client }: Pick<MissionDetail, 'cabinet_id' | 'client_id' | 'client'>): { lists: ClientLists | null; unread: boolean; refetch: () => void } {
  const [lists, setLists] = useState<ClientLists | null>(null)
  const [unread, setUnread] = useState(false)
  const [tick, setTick] = useState(0)
  const refetch = useCallback(() => setTick((t) => t + 1), [])
  const name = client?.name ?? ''
  useEffect(() => {
    const ac = new AbortController()
    let failed = false
    fetchEngagementContext(cabinet_id, client_id, ac.signal, () => { failed = true }).then((context) => {
      if (ac.signal.aborted) return
      setUnread(failed)
      setLists(clientListsOf(name, context))
    })
    return () => ac.abort()
  }, [cabinet_id, client_id, name, tick])
  return { lists, unread, refetch }
}
