import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { useClientMissions, type ClientMission } from '../useClientMissions'
import { directivesTask, evaluationsTask, laterTask, missionTasks, noteTask, sortTasks, type ClientTask, type MissionFacts } from './clientTasks'
import {
  readActions, readDirectives, readDocuments, readEvaluations, readNextInterview, readNotes, readQuestionnaires,
  type FactsByMission, type HomeInterview,
} from './readClientHome'

/** Ce qui n'a pas pu être lu, en mots pour le client. */
const SOURCES = {
  actions: "votre plan d'action", questionnaires: 'votre questionnaire', documents: 'vos documents', notes: 'vos notes de cadrage',
  directives: 'vos directives', evaluations: 'vos évaluations',
} as const

interface Loaded {
  facts: Map<string, MissionFacts>
  others: ClientTask[]
  interview: HomeInterview | null
  interviewFailed: boolean
  failed: string[]
}

export interface ClientHomeApi {
  missions: ClientMission[]
  tasks: ClientTask[]
  /** Actions acceptées dont la date est encore à venir, une ligne par mission. */
  later: ClientTask[]
  /** Notes de cadrage à lire, sans obligation de répondre. */
  notes: ClientTask[]
  interview: HomeInterview | null
  interviewFailed: boolean
  /** Rubriques qui n'ont pas pu être lues : la liste est peut-être incomplète. */
  failed: string[]
  loading: boolean
  /** Les missions elles-mêmes ne se chargent pas : rien à montrer. */
  error: boolean
  refetch: () => void
}

function valueOf<T>(name: string, result: PromiseSettledResult<T>): T | null {
  if (result.status === 'fulfilled') return result.value
  console.error(`[useClientHome] ${name}:`, result.reason instanceof Error ? result.reason.message : result.reason)
  return null
}

async function load(missions: ClientMission[], userId: string, signal: AbortSignal): Promise<Loaded> {
  const [actions, questionnaires, documents, directives, evaluations, interview, notes] = await Promise.allSettled([
    readActions(missions, signal), readQuestionnaires(missions, userId, signal), readDocuments(missions, signal),
    readDirectives(signal), readEvaluations(signal), readNextInterview(missions, signal),
    readNotes(missions.map((m) => m.id), signal),
  ])
  if (signal.aborted) throw new Error('abandon')
  const perMission: [keyof typeof SOURCES, FactsByMission | null][] = [
    ['actions', valueOf('actions', actions)], ['questionnaires', valueOf('questionnaires', questionnaires)],
    ['documents', valueOf('documents', documents)], ['notes', valueOf('notes', notes)],
  ]
  const asked = valueOf('directives', directives)
  const evaluated = valueOf('evaluations', evaluations)
  const failed = perMission.filter(([, value]) => value === null).map(([key]) => SOURCES[key])
  if (asked === null) failed.push(SOURCES.directives)
  if (evaluated === null) failed.push(SOURCES.evaluations)
  return {
    // Chaque lecture remplit sa part des faits de la mission.
    facts: new Map(missions.map((m) => [m.id, Object.assign({}, ...perMission.map(([, value]) => value?.get(m.id))) as MissionFacts])),
    others: [...directivesTask(asked ?? []), ...evaluationsTask(evaluated ?? [])],
    interview: valueOf('interview', interview), interviewFailed: interview.status === 'rejected', failed,
  }
}

const NONE: ClientTask[] = []

/** Tout ce que l'accueil et la liste des missions montrent au client, en une seule lecture. */
export function useClientHome(): ClientHomeApi {
  const { profile } = useAuth()
  const { missions, loading: missionsLoading, error, refetch: refetchMissions } = useClientMissions()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const userId = profile?.id

  useEffect(() => {
    if (missionsLoading || error || !userId) return
    const ac = new AbortController()
    load(missions, userId, ac.signal).then((next) => { if (!ac.signal.aborted) setLoaded(next) }).catch((err: unknown) => {
      if (!ac.signal.aborted) console.error('[useClientHome]', err instanceof Error ? err.message : err)
    })
    return () => ac.abort()
  }, [missions, missionsLoading, error, userId])

  const tasks = useMemo(() => (loaded
    ? sortTasks([...missions.flatMap((m) => missionTasks(m, loaded.facts.get(m.id) ?? {})), ...loaded.others]) : NONE), [loaded, missions])
  const later = useMemo(() => (loaded
    ? sortTasks(missions.map((m) => laterTask(m, loaded.facts.get(m.id)?.actions)).filter((t): t is ClientTask => t !== null)) : NONE), [loaded, missions])
  const notes = useMemo(() => (loaded ? missions.map((m) => noteTask(m, loaded.facts.get(m.id)?.note)).filter((t): t is ClientTask => t !== null) : NONE), [loaded, missions])
  const refetch = useCallback(() => { setLoaded(null); refetchMissions() }, [refetchMissions])

  return {
    missions, tasks, later, notes, refetch, error: error !== null, loading: error === null && (missionsLoading || loaded === null),
    interview: loaded?.interview ?? null, interviewFailed: loaded?.interviewFailed ?? false, failed: loaded?.failed ?? [],
  }
}
