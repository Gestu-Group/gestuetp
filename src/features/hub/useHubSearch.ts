import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { useGroupPermissions } from '../../hooks/useGroupPermissions'
import { useEdition } from '../edition/EditionContext'

export interface SearchHit { id: string; label: string; detail?: string }

export interface HubSearchResults {
  missions: SearchHit[]
  /** Clients d'un cabinet, ouverts par leur fiche client. */
  clients: SearchHit[]
  /** Assujettis d'un régulateur, ou filiales d'un groupe. */
  entities: SearchHit[]
}

export const MIN_CHARS = 2
const LIMIT = 6
/** Organisations lues avant de séparer clients et filiales. */
const ORG_LIMIT = 24
const NOTHING: HubSearchResults = { missions: [], clients: [], entities: [] }

/** Échappe les jokers ilike (%, _, \) pour une recherche littérale. */
const escapeLike = (s: string): string => s.replace(/[\\%_]/g, (c) => `\\${c}`)

interface Scope { orgId: string; userId: string; supervises: boolean; hasClients: boolean; isGroup: boolean }

/** Parmi ces organisations, celles que rattache un lien de supervision ou de groupe. */
async function readAttached(ids: string[], signal: AbortSignal): Promise<Set<string>> {
  const { data, error } = await supabase.from('organization_relationships').select('target_org_id')
    .in('target_org_id', ids).eq('status', 'active').in('nature', ['group_ownership', 'regulatory_supervision']).abortSignal(signal)
  if (error) throw new Error(error.message)
  return new Set((data ?? []).map((r) => r.target_org_id))
}

/** Fiche client du cabinet, par organisation. Les clients de démonstration restent à leur auteur. */
async function readClientIds(ids: string[], own: string, orgId: string, signal: AbortSignal): Promise<Map<string | null, string>> {
  const { data, error } = await supabase.from('cabinet_clients').select('id, client_org_id')
    .eq('cabinet_id', orgId).in('client_org_id', ids).is('archived_at', null).or(own).abortSignal(signal)
  if (error) throw new Error(error.message)
  return new Map((data ?? []).map((r) => [r.client_org_id, r.id]))
}

async function search(q: string, { orgId, userId, supervises, hasClients, isGroup }: Scope, signal: AbortSignal): Promise<HubSearchResults> {
  const pattern = `%${escapeLike(q)}%`
  const own = `is_demo.eq.false,demo_owner_id.eq.${userId}`
  const [missions, orgs] = await Promise.all([
    supabase.from('missions').select('id, name').eq('cabinet_id', orgId).or(own).ilike('name', pattern).limit(LIMIT).abortSignal(signal),
    supabase.from('organizations').select('id, name, sector').neq('id', orgId).ilike('name', pattern).order('name').limit(ORG_LIMIT).abortSignal(signal),
  ])
  const failed = missions.error ?? orgs.error
  if (failed) throw new Error(failed.message)

  const result: HubSearchResults = { missions: (missions.data ?? []).map((m) => ({ id: m.id, label: m.name })), clients: [], entities: [] }
  const found = orgs.data ?? []
  if (found.length === 0) return result
  const ids = found.map((o) => o.id)
  const [clientIds, attached] = await Promise.all([
    hasClients && !supervises ? readClientIds(ids, own, orgId, signal) : new Map<string | null, string>(),
    supervises || isGroup ? readAttached(ids, signal) : new Set<string>(),
  ])
  for (const o of found) {
    const hit = { label: o.name, detail: o.sector ?? undefined }
    const clientId = clientIds.get(o.id)
    if (clientId) result.clients.push({ id: clientId, ...hit })
    else if (attached.has(o.id)) result.entities.push({ id: o.id, ...hit })
  }
  return { ...result, clients: result.clients.slice(0, LIMIT), entities: result.entities.slice(0, LIMIT) }
}

/** Recherche du Hub. Les règles de lecture de la base restent la seule limite d'accès. */
export function useHubSearch(query: string): HubSearchResults & { loading: boolean; error: boolean; retry: () => void } {
  const { profile } = useAuth()
  const { hasCapability } = useEdition()
  const { isGroup } = useGroupPermissions()
  const orgId = profile?.organization_id
  const userId = profile?.id
  const supervises = hasCapability('supervision')
  const hasClients = hasCapability('client_portal')
  const [results, setResults] = useState(NOTHING)
  const [settled, setSettled] = useState<{ q: string; error: boolean }>({ q: '', error: false })
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => { setSettled({ q: '', error: false }); setAttempt((n) => n + 1) }, [])
  const q = query.trim()

  useEffect(() => {
    if (q.length < MIN_CHARS || !orgId || !userId) {
      setResults(NOTHING)
      setSettled({ q, error: false })
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      search(q, { orgId, userId, supervises, hasClients, isGroup }, controller.signal)
        .then((found) => { if (!controller.signal.aborted) { setResults(found); setSettled({ q, error: false }) } })
        .catch((e: unknown) => {
          if (controller.signal.aborted) return
          console.error('useHubSearch:', e instanceof Error ? e.message : e)
          setResults(NOTHING)
          setSettled({ q, error: true })
        })
    }, 200)
    return () => { clearTimeout(timer); controller.abort() }
  }, [q, orgId, userId, supervises, hasClients, isGroup, attempt])

  // Tant que la réponse à cette saisie n'est pas là, ne rien proposer de la précédente.
  const loading = settled.q !== q
  return { ...(loading ? NOTHING : results), loading, error: !loading && settled.error, retry }
}
