import type { DomainWithControls } from '../../frameworks/useFrameworkDetail'
import { conformityOf, scopeDomains, type CountedAssessment } from '../frame/missionCounts'
import { countLevels, type LevelCounts } from './auditConclusion'
import type { DomainResult } from './ResultsCard'

/** Score, niveaux et domaines des contrôles du périmètre. */
export function closureResults(domains: DomainWithControls[], assessments: CountedAssessment[], excluded: Set<string>, only?: Set<string>): { score: number | null; levels: LevelCounts; domains: DomainResult[] } {
  const scoped = scopeDomains(domains, excluded, only)
  const inDomain = (d: DomainWithControls): CountedAssessment[] => {
    const ids = new Set(d.controls.map((c) => c.id))
    return assessments.filter((a) => ids.has(a.control_id))
  }
  const all = scoped.flatMap(inDomain)
  return {
    score: conformityOf(all)?.score ?? null,
    levels: countLevels(all),
    domains: scoped.map((d) => ({ id: d.id, name: d.name, score: conformityOf(inDomain(d))?.score ?? null })),
  }
}
