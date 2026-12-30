import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { openedOn, readRecentFiles } from '../../lib/recentFiles'
import type { RecentFile, RecentKind } from '../../lib/recentFiles'
import { useAuth } from '../../hooks/useAuth'
import { useEdition } from '../edition/EditionContext'
import { useVocab } from '../edition/useVocab'

export interface RecentRow { key: string; kind: RecentKind; label: string; detail: string; when: string; to: string }

const SHOWN = 3

/** « Missions » devient « Mission ». Un libellé en plusieurs mots reste tel que l'organisation l'a choisi. */
const singular = (term: string): string => (/^\S+s$/.test(term) ? term.slice(0, -1) : term)

interface Named { name: string; detail: string | null }

/** Relit les noms en base : un dossier supprimé ou dont l'accès a été retiré n'est pas rendu. */
async function readNames(files: RecentFile[], signal: AbortSignal): Promise<Map<string, Named>> {
  const ids = (kind: RecentKind): string[] => files.filter((f) => f.kind === kind).map((f) => f.id)
  const [missions, clients, entities] = [ids('mission'), ids('client'), ids('entity')]
  const [m, c, e] = await Promise.all([
    missions.length ? supabase.from('missions').select('id, name, client_id').in('id', missions).abortSignal(signal) : null,
    clients.length ? supabase.from('cabinet_clients').select('id, client_org_id').in('id', clients).abortSignal(signal) : null,
    entities.length ? supabase.from('organizations').select('id, name, sector').in('id', entities).abortSignal(signal) : null,
  ])
  const orgIds = [...(m?.data ?? []).map((x) => x.client_id), ...(c?.data ?? []).map((x) => x.client_org_id)].filter((v): v is string => Boolean(v))
  const o = orgIds.length ? await supabase.from('organizations').select('id, name, sector').in('id', orgIds).abortSignal(signal) : null
  const failed = m?.error ?? c?.error ?? e?.error ?? o?.error
  if (failed) throw new Error(failed.message)

  const orgs = new Map([...(o?.data ?? []), ...(e?.data ?? [])].map((x) => [x.id, x]))
  const names = new Map<string, Named>()
  for (const x of m?.data ?? []) names.set(`mission-${x.id}`, { name: x.name, detail: orgs.get(x.client_id ?? '')?.name ?? null })
  for (const x of c?.data ?? []) {
    const org = orgs.get(x.client_org_id ?? '')
    if (org) names.set(`client-${x.id}`, { name: org.name, detail: org.sector })
  }
  for (const x of e?.data ?? []) names.set(`entity-${x.id}`, { name: x.name, detail: x.sector })
  return names
}

export function useRecentFiles(): { rows: RecentRow[]; loading: boolean; error: boolean } {
  const { profile } = useAuth()
  const { hasCapability, loading: editionLoading } = useEdition()
  const vocab = useVocab()
  const userId = profile?.id
  const orgId = profile?.organization_id
  // Une fiche client n'a de page que dans un cabinet.
  const clientPages = hasCapability('client_portal') && !hasCapability('supervision')
  const files = useMemo(
    () => (userId && orgId && !editionLoading ? readRecentFiles(userId, orgId).filter((f) => f.kind !== 'client' || clientPages) : []),
    [userId, orgId, editionLoading, clientPages],
  )
  const [names, setNames] = useState<Map<string, Named> | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (files.length === 0) return
    const controller = new AbortController()
    setNames(null)
    setError(false)
    readNames(files, controller.signal)
      .then((found) => { if (!controller.signal.aborted) setNames(found) })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return
        console.error('useRecentFiles:', e instanceof Error ? e.message : e)
        setError(true)
      })
    return () => controller.abort()
  }, [files])

  const rows = useMemo(() => {
    const base: Record<RecentKind, string> = { mission: vocab.missionRouteBase, client: '/clients', entity: vocab.entityRouteBase }
    const type: Record<RecentKind, string> = { mission: singular(vocab.missionTerm), client: 'Client', entity: vocab.entitySingular }
    return files.flatMap((f): RecentRow[] => {
      const key = `${f.kind}-${f.id}`
      const found = names?.get(key)
      if (!found) return []
      const kindLabel = type[f.kind].charAt(0).toUpperCase() + type[f.kind].slice(1)
      return [{ key, kind: f.kind, label: found.name, detail: found.detail ? `${kindLabel}, ${found.detail}` : kindLabel, when: openedOn(f.at), to: `${base[f.kind]}/${f.id}` }]
    }).slice(0, SHOWN)
  }, [files, names, vocab])

  return { rows, loading: files.length > 0 && !names && !error, error }
}
