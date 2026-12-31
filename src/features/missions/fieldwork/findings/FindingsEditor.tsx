import { useState } from 'react'
import { Plus } from 'lucide-react'
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { useToast } from '../../../../hooks/useToast'
import { PromoteFindingModal } from '../../../risk/PromoteFindingModal'
import { useInterControlCtx } from '../interControl'
import type { AssessmentWithControl } from '../../useAuditorAssessments'
import type { Evaluation } from '../evaluate/useEvaluation'
import { FindingCard } from './FindingCard'
import type { ProofSources } from './FindingExtras'
import type { MenuAction } from './FindingMenu'
import { SystemicPicker } from './SystemicPicker'
import type { AssessmentFinding } from './useAssessmentFindings'

export function FindingsEditor({ assessment, evaluation, proofs, showErrors }: { assessment: AssessmentWithControl; evaluation: Evaluation; proofs: ProofSources; showErrors: boolean }): JSX.Element {
  const { findings, moveFinding, updateFinding, flush, refetch } = evaluation.findingsHook
  const linked = useInterControlCtx()
  const toast = useToast()
  const [removing, setRemoving] = useState<AssessmentFinding | null>(null)
  const [promoting, setPromoting] = useState<AssessmentFinding | null>(null)
  const [sharing, setSharing] = useState<AssessmentFinding | null>(null)
  const [busy, setBusy] = useState(false)
  const targets = linked?.linkedTargets(assessment.control_id) ?? []

  const share = async (assessmentIds: string[]): Promise<void> => {
    if (!linked || !sharing) return
    setBusy(true)
    const group = crypto.randomUUID()
    // Les autres contrôles reçoivent le texte affiché : l'enregistrer d'abord.
    const ok = await flush() && await updateFinding(sharing.id, { systemic_group_id: group, is_systemic_origin: true }) && await linked.createSystemic(sharing, assessmentIds, group)
    setBusy(false)
    if (!ok) { toast.error('Le constat n’a pas été repris. Réessayez dans un instant.'); return }
    linked.refetch()
    setSharing(null)
    toast.success(`Constat repris sur ${assessmentIds.length + 1} contrôles`)
  }

  const save = async (f: AssessmentFinding): Promise<boolean> => {
    const ok = await evaluation.saveTemplate({ classification: f.classification, description: f.description, risks: f.risk?.trim() ? [f.risk.trim()] : [], recommendations: f.recommendation?.trim() ? [f.recommendation.trim()] : [] })
    if (ok) toast.success('Constat enregistré dans la bibliothèque')
    else toast.error('Le constat n’a pas été enregistré. Réessayez dans un instant.')
    return ok
  }

  const actionsOf = (f: AssessmentFinding, i: number): MenuAction[] => [
    ...(!f.systemic_group_id && f.classification !== 'strength' && f.description.trim() && targets.length > 0 ? [{ label: 'Reprendre sur d’autres contrôles', onClick: () => setSharing(f) }] : []),
    ...(f.classification !== 'strength' && !f.promoted_at && f.description.trim() ? [{ label: 'Ajouter au registre des risques', onClick: () => { void flush().then((ok) => { if (ok) setPromoting(f) }) } }] : []),
    ...(i > 0 ? [{ label: 'Monter', onClick: () => void moveFinding(f.id, 'up') }] : []),
    ...(i < findings.length - 1 ? [{ label: 'Descendre', onClick: () => void moveFinding(f.id, 'down') }] : []),
    { label: 'Supprimer', danger: true, onClick: () => (f.description.trim() ? setRemoving(f) : void evaluation.removeFinding(f.id)) },
  ]

  return (
    <div className="space-y-4">
      {findings.map((f, i) => (
        <FindingCard key={f.id} finding={f} index={i} templates={evaluation.templates} checklist={evaluation.checklist} proofs={proofs} actions={actionsOf(f, i)}
          sharedBy={linked?.groupCount(f.systemic_group_id) ?? 0} showErrors={showErrors} onEdit={(patch) => evaluation.editFinding(f, patch)} onSaveToLibrary={save} />
      ))}
      <button type="button" className={`${SECONDARY_BUTTON} gap-1.5`} onClick={() => void evaluation.addFinding({ classification: 'minor_nc', priority: 'medium' })}><Plus size={15} aria-hidden="true" /> Ajouter un autre constat</button>

      <ConfirmDialog open={removing !== null} title="Supprimer ce constat ?" confirmLabel="Supprimer" variant="danger" message="Le constat, son risque et sa recommandation seront effacés."
        onClose={() => setRemoving(null)} onConfirm={() => { if (removing) void evaluation.removeFinding(removing.id); setRemoving(null) }} />
      {promoting && <PromoteFindingModal finding={promoting} onClose={() => setPromoting(null)} onDone={() => void refetch()} />}
      {sharing && <SystemicPicker findingLabel={sharing.description} targets={targets} saving={busy} onConfirm={(ids) => void share(ids)} onClose={() => setSharing(null)} />}
    </div>
  )
}
