import { conformityScore } from '../../../../lib/conformity'
import type { AssessmentFinding } from '../../../../types/database.types'

/** Où en est un résultat pour le client. « examining » et « reviewing » : contesté, l'équipe y travaille. */
export type ClientResultState = 'to_validate' | 'validated' | 'examining' | 'reviewing'

export type ClientFinding = Pick<
  AssessmentFinding,
  'id' | 'classification' | 'description' | 'risk' | 'recommendation' | 'priority' | 'proposed_deadline'
>

export interface ClientContest {
  id: string
  reason: string
  contested_at: string
  /** Niveau affiché au client quand il a contesté. */
  previous_level: string | null
  /** Connue du client une fois le résultat renvoyé. */
  response: string | null
  response_at: string | null
}

/** Ligne de la fonction client_mission_results. */
export interface ClientResultRow {
  assessment_id: string
  control_id: string
  state: ClientResultState
  conformity_level: string | null
  findings: ClientFinding[]
  contests: ClientContest[]
  reserve: string | null
}

export interface ClientResult {
  id: string
  controlId: string
  code: string
  name: string
  requirement: string | null
  domainId: string
  domainName: string
  state: ClientResultState
  level: string | null
  findings: ClientFinding[]
  contests: ClientContest[]
  reserve: string | null
}

export type ResultsView = 'a-valider' | 'contestes' | 'valides' | 'tous'

export const isResultsView = (v: string | null): v is ResultsView =>
  v === 'a-valider' || v === 'contestes' || v === 'valides' || v === 'tous'

export const isContested = (r: Pick<ClientResult, 'state'>): boolean => r.state === 'examining' || r.state === 'reviewing'

/** Renvoyé après une contestation, avec la réponse de l'équipe. */
export const isReturned = (r: Pick<ClientResult, 'state' | 'contests'>): boolean => r.state === 'to_validate' && r.contests.length > 0

/**
 * Un écart s'examine seul. Même règle que la validation groupée côté serveur (approve_client_results) :
 * conforme ou non applicable, sans non-conformité relevée, jamais contesté.
 */
export function needsExam(r: Pick<ClientResult, 'level' | 'findings' | 'contests'>): boolean {
  const compliant = r.level === 'c' || r.level === 'na'
  return !compliant || r.contests.length > 0 || r.findings.some((f) => f.classification === 'major_nc' || f.classification === 'minor_nc')
}

export function inView(r: ClientResult, view: ResultsView): boolean {
  if (view === 'a-valider') return r.state === 'to_validate'
  if (view === 'contestes') return isContested(r)
  if (view === 'valides') return r.state === 'validated'
  return true
}

/** Dans la liste « À valider », les résultats auxquels l'équipe a répondu passent en premier. */
export const returnedFirst = (a: ClientResult, b: ClientResult): number => Number(isReturned(b)) - Number(isReturned(a))

export interface ResultCounts {
  total: number
  toValidate: number
  contested: number
  validated: number
}

export function countResults(results: ClientResult[]): ResultCounts {
  return {
    total: results.length,
    toValidate: results.filter((r) => r.state === 'to_validate').length,
    contested: results.filter(isContested).length,
    validated: results.filter((r) => r.state === 'validated').length,
  }
}

export interface DomainScore {
  id: string
  name: string
  score: number | null
  count: number
}

export function domainScores(results: ClientResult[]): DomainScore[] {
  const byDomain = new Map<string, ClientResult[]>()
  for (const r of results) byDomain.set(r.domainId, [...(byDomain.get(r.domainId) ?? []), r])
  return [...byDomain.values()].map((list) => ({
    id: list[0].domainId, name: list[0].domainName, count: list.length, score: conformityScore(list.map((r) => r.level)),
  }))
}

export interface ScoreBand {
  label: string
  /** Couleur du texte, lisible sur fond blanc. */
  text: string
  bar: string
}

/** Seuils communs à la plateforme : 80, 60 et 40. */
export function scoreBand(score: number): ScoreBand {
  if (score >= 80) return { label: 'Maîtrisé', text: '#1B7A43', bar: '#27AE60' }
  if (score >= 60) return { label: 'Satisfaisant', text: '#2D6A4F', bar: '#40916C' }
  if (score >= 40) return { label: 'À renforcer', text: '#7A5C10', bar: '#D4A843' }
  return { label: 'Insuffisant', text: '#A93226', bar: '#C0392B' }
}

export const formatDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

export const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`
