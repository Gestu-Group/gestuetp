import { conformityScore } from '../../../../lib/conformity'
import type { NaReason, SentFinding, SentObservation } from '../../../../types/database.types'

export type ClientFinding = SentFinding
export type ClientObservation = SentObservation

export interface ClientResult {
  id: string
  controlId: string
  code: string
  name: string
  requirement: string | null
  domainId: string
  domainName: string
  /** L'équipe corrige ce résultat : le client lit encore le dernier résultat transmis. */
  correcting: boolean
  level: string | null
  findings: ClientFinding[]
  observations: ClientObservation[]
  /** Pourquoi le contrôle ne s'applique pas. */
  naReason?: NaReason | null
  naDetails?: string | null
}

export type ResultsView = 'tous' | 'ecarts' | 'observations'

export const isResultsView = (v: string | null): v is ResultsView => v === 'tous' || v === 'ecarts' || v === 'observations'

type Observed = Pick<ClientResult, 'correcting' | 'observations'>

/** Nouvelle version lue par le client après une observation retenue. */
export const isUpdated = (r: Observed): boolean => !r.correcting && r.observations.at(-1)?.decision === 'changed'

/** L'équipe n'a pas encore examiné la dernière observation. */
export const isWaiting = (r: Observed): boolean => r.observations.length > 0 && r.observations.at(-1)?.decision === null

export function hasGap(r: Pick<ClientResult, 'level' | 'findings'>): boolean {
  return (r.level !== 'c' && r.level !== 'na') || r.findings.some((f) => f.classification === 'major_nc' || f.classification === 'minor_nc')
}

export function inView(r: ClientResult, view: ResultsView): boolean {
  if (view === 'ecarts') return hasGap(r)
  if (view === 'observations') return r.observations.length > 0
  return true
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

export { plural } from '../../../../lib/plural'
