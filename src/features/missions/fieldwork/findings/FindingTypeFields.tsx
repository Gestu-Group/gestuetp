import { FINDING_PRIORITIES, FINDING_TYPES } from '../../../../lib/constants'
import { INPUT, LABEL } from '../../scoping/formStyles'
import type { AssessmentFinding, FindingPatch } from './useAssessmentFindings'

/** Type et priorité. Changer de type propose la priorité habituelle de ce type. */
export function FindingTypeFields({ finding, onChange }: { finding: AssessmentFinding; onChange: (patch: FindingPatch) => void }): JSX.Element {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className={LABEL}>Type
        <select value={finding.classification} className={`${INPUT} font-normal`} onChange={(e) => {
          const type = FINDING_TYPES.find((t) => t.value === e.target.value)
          if (type) onChange({ classification: type.value, priority: type.priority })
        }}>{FINDING_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
      </label>
      {finding.classification !== 'strength' && (
        <label className={LABEL}>Priorité
          <select value={finding.priority ?? ''} className={`${INPUT} font-normal`} onChange={(e) => onChange({ priority: FINDING_PRIORITIES.find((p) => p.value === e.target.value)?.value ?? null })}>
            <option value="">Choisir</option>
            {FINDING_PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
      )}
    </div>
  )
}
