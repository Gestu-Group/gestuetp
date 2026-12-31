import { useState } from 'react'
import { SafeMarkdown } from '../../../components/ui/SafeMarkdown'
import { FINDING_PRIORITIES } from '../../../lib/constants'
import { PromoteFindingModal } from '../../risk/PromoteFindingModal'
import { TEXT_LINK } from '../frame/frameStyles'
import { TAG } from '../scoping/formStyles'
import type { AssessmentWithControl } from '../useAuditorAssessments'
import { findingType } from './evaluate/answer'
import { CONFORMITY_LABELS } from './findings/conformityRules'
import type { AssessmentFinding, UseAssessmentFindingsReturn } from './findings/useAssessmentFindings'
import { SubmissionNotes } from './SubmissionNotes'

const LABELS: Record<string, string> = CONFORMITY_LABELS

function Text({ label, children }: { label: string; children: string }): JSX.Element {
  return <div><p className="font-semibold text-gray-900">{label}</p><SafeMarkdown className="text-gray-800 [overflow-wrap:anywhere]">{children}</SafeMarkdown></div>
}

/** Un contrôle déjà soumis, ou en cours chez un collègue : la conclusion et ce qui l'explique. */
export function ControlReviewView({ assessment, findingsHook }: { assessment: AssessmentWithControl; findingsHook: UseAssessmentFindingsReturn }): JSX.Element {
  const [promoting, setPromoting] = useState<AssessmentFinding | null>(null)
  const { findings, loading, error, refetch } = findingsHook
  return (
    <div className="space-y-4 text-[13px]">
      <div>
        <h3 className="text-base font-bold text-gray-900">Conclusion</h3>
        <p className="text-sm text-gray-900">{assessment.conformity_level ? LABELS[assessment.conformity_level] : 'Pas encore de conclusion'}</p>
      </div>
      <SubmissionNotes assessment={assessment} />
      {assessment.conformity_override_reason && <Text label="Pourquoi cette conclusion diffère des constats">{assessment.conformity_override_reason}</Text>}
      {assessment.observations && <Text label="Observations">{assessment.observations}</Text>}
      {assessment.evidence_notes && <Text label="Notes sur les preuves">{assessment.evidence_notes}</Text>}
      {error ? <p role="alert" className="text-red-700">{error}</p> : loading ? <p className="text-gray-700">Chargement...</p>
        : findings.length === 0 && <p className="text-gray-700">Aucun constat sur ce contrôle.</p>}
      {findings.map((f, i) => {
        const type = findingType(f.classification)
        const priority = FINDING_PRIORITIES.find((p) => p.value === f.priority)
        return (
          <article key={f.id} aria-label={`Constat ${i + 1}`} className="space-y-3 rounded-xl border border-gray-400 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-bold text-gray-900">Constat {i + 1}</h4>
              <span className={`${TAG} ${type.tone}`}>{type.label}</span>
              {priority && <span className={`${TAG} bg-gray-100 text-gray-800`}>Priorité {priority.label.toLowerCase()}</span>}
            </div>
            <Text label="Constat">{f.description}</Text>
            {f.risk && <Text label="Risque">{f.risk}</Text>}
            {f.recommendation && <Text label="Recommandation">{f.recommendation}</Text>}
            {f.classification !== 'strength' && (f.promoted_at ? <p className="text-gray-700">Ajouté au registre des risques.</p>
              : <button type="button" className={TEXT_LINK} onClick={() => setPromoting(f)}>Ajouter au registre des risques</button>)}
          </article>
        )
      })}
      {promoting && <PromoteFindingModal finding={promoting} onClose={() => setPromoting(null)} onDone={() => void refetch()} />}
    </div>
  )
}
