import { useMemo } from 'react'
import { longDate } from '../../frame/missionDates'
import { ChangeList } from './ChangeList'
import type { AssessmentHistory } from './useAssessmentHistory'
import { compareVersions } from './versionDiff'

/** À la relecture d'un contrôle corrigé : ce qui était demandé, et ce qui a changé. */
export function ChangesBlock({ history }: { history: AssessmentHistory }): JSX.Element | null {
  const { versions, events, nameOf } = history
  const last = versions.at(-1)
  const previous = versions.at(-2)
  const changes = useMemo(() => (last && previous ? compareVersions(previous, last) : null), [last, previous])
  if (!last || !previous || !changes) return null
  const between = events.filter((e) => e.created_at > previous.submitted_at && e.created_at <= last.submitted_at)
  const asked = between.filter((e) => e.decision === 'rejected').at(-1)
  const answer = events.find((e) => e.id === last.validation_id)?.comment

  return (
    <section aria-labelledby="changes" className="space-y-3 rounded-xl border border-gold-500 bg-white p-4 text-[13px]">
      <div>
        <h3 id="changes" className="text-base font-bold text-gray-900">Ce qui a changé</h3>
        <p className="text-gray-700">Depuis la version {previous.version}, soumise le {longDate(previous.submitted_at)}</p>
      </div>
      {asked?.comment && <p className="whitespace-pre-wrap rounded-lg bg-gold-50 p-3 text-gray-900 [overflow-wrap:anywhere]"><strong className="font-semibold">Demande de {nameOf(asked.validated_by)} :</strong> {asked.comment}</p>}
      {answer && <p className="whitespace-pre-wrap text-gray-900 [overflow-wrap:anywhere]"><strong className="font-semibold">Ce que {nameOf(last.submitted_by)} a corrigé :</strong> {answer}</p>}
      <ChangeList changes={changes} />
    </section>
  )
}
