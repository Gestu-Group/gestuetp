import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { User } from '../../types/database.types'
import { useEdition } from '../edition/EditionContext'
import { useOnboardingTasks } from './useOnboardingTasks'
import { clientWelcome, staffWelcome, type WelcomeContent } from './welcomeContent'

interface Names { orgName: string | null; providers: (string | null)[] }

/** Une lecture en panne n'empêche pas l'accueil : les noms manquent, les textes restent justes. */
async function readNames(profile: User, signal: AbortSignal): Promise<Names> {
  if (profile.role === 'client') {
    const { data, error } = await supabase.rpc('client_mission_contacts').abortSignal(signal)
    if (error && !signal.aborted) console.error('[useWelcomeContent]', error.message)
    return { orgName: null, providers: (data ?? []).map((c) => c.provider_name) }
  }
  if (!profile.organization_id) return { orgName: null, providers: [] }
  const { data, error } = await supabase.from('organizations').select('name').eq('id', profile.organization_id).abortSignal(signal).maybeSingle()
  if (error && !signal.aborted) console.error('[useWelcomeContent]', error.message)
  return { orgName: data?.name ?? null, providers: [] }
}

/** `null` tant que les droits et les noms ne sont pas connus. */
export function useWelcomeContent(profile: User): WelcomeContent | null {
  const { hasCapability, loading: editionLoading } = useEdition()
  const { tasks, loading: tasksLoading } = useOnboardingTasks()
  const [names, setNames] = useState<Names | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void readNames(profile, controller.signal).then((n) => { if (!controller.signal.aborted) setNames(n) })
    return () => controller.abort()
  }, [profile])

  // Sans organisation, il n'y a pas de démarrage à lire.
  if (!names || editionLoading || (tasksLoading && profile.organization_id)) return null
  const supervises = hasCapability('supervision')
  if (profile.role === 'client') return clientWelcome({ providers: names.providers, asksDecision: !supervises })
  return staffWelcome({ orgName: names.orgName, todo: tasks.filter((t) => !t.done), supervises, hasClients: hasCapability('client_portal') })
}
