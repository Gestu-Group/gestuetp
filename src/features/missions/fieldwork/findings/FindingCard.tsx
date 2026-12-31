import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { FINDING_PRIORITIES } from '../../../../lib/constants'
import type { FindingTemplate } from '../../../../types/database.types'
import { TEXT_LINK } from '../../frame/frameStyles'
import { TAG } from '../../scoping/formStyles'
import { findingGaps, findingType, proposalsFor, uniqueTemplates } from '../evaluate/answer'
import type { AssessmentFinding, FindingPatch } from './useAssessmentFindings'
import { FindingExtras, type ProofSources } from './FindingExtras'
import { FindingMenu, type MenuAction } from './FindingMenu'
import { FindingTypeFields } from './FindingTypeFields'
import { ProposalField } from './ProposalField'

interface FindingCardProps {
  finding: AssessmentFinding
  index: number
  templates: FindingTemplate[]
  /** Points à vérifier du référentiel, proposés pour un constat à écrire. */
  checklist: string[]
  proofs: ProofSources
  actions: MenuAction[]
  /** Contrôles qui partagent ce constat, celui-ci compris. */
  sharedBy: number
  showErrors: boolean
  onEdit: (patch: FindingPatch) => void
  onSaveToLibrary: (finding: AssessmentFinding) => Promise<boolean>
}

export function FindingCard({ finding: f, index, templates, checklist, proofs, actions, sharedBy, showErrors, onEdit, onSaveToLibrary }: FindingCardProps): JSX.Element {
  const same = templates.find((t) => t.description.trim() === f.description.trim())
  // Le constat d'origine reste connu si l'auditeur reformule le texte : ses propositions restent disponibles.
  const [origin] = useState<string | null>(same?.id ?? null)
  const [written] = useState(f.description.trim() === '')
  const [typing, setTyping] = useState(written)
  const { risks, recommendations } = proposalsFor(templates, origin, f)
  const type = findingType(f.classification)
  const priority = FINDING_PRIORITIES.find((p) => p.value === f.priority)
  const gaps = showErrors ? findingGaps(f) : []
  const error = (what: string, text: string): string | null => (gaps.includes(what) ? text : null)
  const noPriority = gaps.includes('la priorité')
  const pick = (description: string): void => {
    const t = templates.find((x) => x.description.trim() === description.trim())
    onEdit(t ? { description, classification: t.classification, priority: findingType(t.classification).priority } : { description })
  }

  return (
    <article aria-label={`Constat ${index + 1}`} className="space-y-4 rounded-xl border border-gray-400 bg-white p-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <h4 className="text-sm font-bold text-gray-900">Constat {index + 1}</h4>
          {!typing && (
            <div className="flex flex-wrap items-center gap-2">
              <span className={`${TAG} ${type.tone}`}>{type.label}</span>
              {f.classification !== 'strength' && <span className={`${TAG} bg-gray-100 text-gray-800`}>{priority ? `Priorité ${priority.label.toLowerCase()}` : 'Priorité à choisir'}</span>}
              {sharedBy > 1 && <span className={`${TAG} bg-gray-100 text-gray-800`}>Repris sur {sharedBy} contrôles</span>}
              <button type="button" className={`${TEXT_LINK} gap-1`} onClick={() => setTyping(true)}><Pencil size={13} aria-hidden="true" /> Modifier</button>
            </div>
          )}
          {!typing && (f.ai_generated ? <p className="text-[13px] text-gray-700">Proposé par l’analyse des documents, à relire.</p> : same && <p className="text-[13px] text-gray-700">Repris du constat proposé.</p>)}
        </div>
        <FindingMenu label={`Actions sur le constat ${index + 1}`} actions={actions} />
      </header>

      <ProposalField label={written ? 'Votre constat' : 'Constat'} value={f.description} proposals={written ? [] : uniqueTemplates(templates).map((t) => t.description)}
        error={error('le constat', 'Décrivez ce que vous avez constaté.')} onChange={(description) => onEdit({ description })} onPick={pick} />
      {written && checklist.length > 0 && (
        <label className="block text-[13px] font-semibold text-gray-900">Partir d’un point à vérifier
          <select value="" onChange={(e) => { if (e.target.value) onEdit({ description: e.target.value }) }} className="mt-1.5 block min-h-11 w-full rounded-lg border border-gray-400 bg-white px-3 text-sm font-normal text-gray-900">
            <option value="">Choisir un point</option>
            {checklist.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      )}
      {(typing || noPriority) && (
        <div>
          <FindingTypeFields finding={f} onChange={onEdit} />
          {noPriority && <p role="alert" data-field-error className="mt-1 text-[13px] text-red-700">Choisissez une priorité.</p>}
        </div>
      )}

      {f.classification !== 'strength' && (
        <div className="grid gap-4 md:grid-cols-2">
          <ProposalField label="Risque" value={f.risk ?? ''} proposals={risks} openWhenEmpty rows={4} onChange={(risk) => onEdit({ risk })} />
          <ProposalField label="Recommandation" value={f.recommendation ?? ''} proposals={recommendations} openWhenEmpty rows={4}
            error={error('la recommandation', 'Une non-conformité demande une recommandation.')} onChange={(recommendation) => onEdit({ recommendation })} />
        </div>
      )}
      {written && !same && <p className="text-[13px] text-gray-700">Aucune proposition pour un constat que vous écrivez. Enregistrez-le dans la bibliothèque pour le retrouver la prochaine fois.</p>}
      <FindingExtras finding={f} proofs={proofs} onChange={onEdit} onSaveToLibrary={f.description.trim() && same?.scope !== 'cabinet' ? () => onSaveToLibrary(f) : undefined} />
    </article>
  )
}
