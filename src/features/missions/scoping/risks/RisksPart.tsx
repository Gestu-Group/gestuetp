import { useMemo, useState } from 'react'
import { Plus, Sparkles } from 'lucide-react'
import { AiPreflightPanel } from '../../../../components/ui/AiPreflightPanel'
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { useFeatureFlag } from '../../../../hooks/useFeatureFlag'
import { useToast } from '../../../../hooks/useToast'
import type { DomainWithControls } from '../../../frameworks/useFrameworkDetail'
import { PromoteRiskModal } from '../../../risk/PromoteRiskModal'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { scopeDomains } from '../../frame/missionCounts'
import { controlIndex, type ControlInfo } from '../controls/controlIndex'
import type { RiskDraft, ScopingActions } from '../useScopingActions'
import type { ScopingRisk } from '../useScopingData'
import { RiskDialog } from './RiskDialog'
import { RiskProposals } from './RiskProposals'
import { RiskRow } from './RiskRow'
import type { RiskProposalsApi } from './useRiskProposals'

interface RisksPartProps {
  domains: DomainWithControls[]
  excluded: Set<string>
  risks: ScopingRisk[]
  actions: ScopingActions
  /** Le questionnaire a au moins une réponse. */
  hasAnswers: boolean
  /** Propositions gardées tant que le cadrage est ouvert : l'analyse ne se relance pas à chaque visite. */
  api: RiskProposalsApi
  /** Faux quand la mission est clôturée. */
  canEdit: boolean
  onPromoted: () => void
}

const NEW_RISK: RiskDraft = { id: null, title: '', level: 'medium', description: '', source: '', controlIds: [] }

/** Partie « Risques initiaux » : chaque risque désigne les contrôles que l'équipe examinera en premier. */
export function RisksPart({ domains, excluded, risks, actions, hasAnswers, api, canEdit, onPromoted }: RisksPartProps): JSX.Element {
  const toast = useToast()
  const flag = useFeatureFlag('smart_risks_ai')
  const [editing, setEditing] = useState<{ draft: RiskDraft; linkOnly: boolean; proposal?: RiskDraft } | null>(null)
  const [deleting, setDeleting] = useState<RiskDraft | null>(null)
  const [promoting, setPromoting] = useState<ScopingRisk | null>(null)
  const index = useMemo(() => controlIndex(scopeDomains(domains, excluded)), [domains, excluded])
  const controls = useMemo(() => [...index.values()], [index])
  const linkedTo = (r: ScopingRisk): ControlInfo[] => r.control_ids.flatMap((id) => index.get(id) ?? [])
  const draftOf = (r: ScopingRisk): RiskDraft => ({ id: r.id, title: r.title, level: r.risk_level, description: r.description ?? '', source: r.source ?? '', controlIds: linkedTo(r).map((c) => c.id) })
  const audited = (p: RiskDraft): RiskDraft => ({ ...p, controlIds: p.controlIds.filter((id) => index.has(id)) })
  const proposals = api.proposals.map(audited)

  const save = async (risk: RiskDraft, proposal?: RiskDraft): Promise<string | null> => {
    const refusal = await actions.saveRisk(risk)
    if (!refusal) { toast.success('Risque enregistré'); if (proposal) api.dismiss(proposal) }
    return refusal
  }
  const remove = async (id: string): Promise<void> => {
    const refusal = await actions.removeRisk(id)
    if (refusal) toast.error(refusal)
    else { toast.success('Risque supprimé'); setEditing(null) }
    setDeleting(null)
  }

  return (
    <div className="space-y-4">
      <section className={CARD}>
        <h2 className={CARD_TITLE}>Risques initiaux</h2>
        <p className="mt-1 text-[13px] text-gray-700">Reliez chaque risque aux contrôles concernés : vos auditeurs les examineront en premier. Cette partie est facultative et reste interne à votre équipe.</p>
        {risks.length > 0 && (
          <ul className="mt-2 divide-y divide-gray-200">
            {risks.map((r) => (
              <RiskRow key={r.id} risk={r} canEdit={canEdit} controls={linkedTo(r)} onEdit={() => setEditing({ draft: draftOf(r), linkOnly: false })} onLink={() => setEditing({ draft: draftOf(r), linkOnly: true })} onPromote={() => setPromoting(r)} />
            ))}
          </ul>
        )}
        {canEdit && <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11 gap-2`} onClick={() => setEditing({ draft: NEW_RISK, linkOnly: false })}><Plus size={16} aria-hidden="true" /> Ajouter un risque</button>
          {!flag.loading && flag.enabled && hasAnswers && (
            <button type="button" className={`${SECONDARY_BUTTON} min-h-11 gap-2`} disabled={api.loading} onClick={() => void api.propose()}><Sparkles size={16} aria-hidden="true" /> {api.loading ? 'Analyse en cours...' : 'Proposer d’après le questionnaire'}</button>
          )}
        </div>}
        <p className="mt-2 text-[13px] text-gray-600">{canEdit ? 'Rien n’est ajouté sans votre accord.' : 'La mission est clôturée : les risques ne changent plus.'}</p>
        <AiPreflightPanel reason={api.skipped} onDismiss={api.clearSkipped} />
      </section>
      {canEdit && proposals.length > 0 && <RiskProposals proposals={proposals} saving={actions.saving} onAccept={(p) => save(p, p)} onReview={(draft) => setEditing({ draft, linkOnly: false, proposal: draft })} onDismiss={api.dismiss} />}
      {editing && !deleting && (
        <RiskDialog initial={editing.draft} linkOnly={editing.linkOnly} controls={controls} saving={actions.saving} onSave={(risk) => save(risk, editing.proposal)} onDelete={editing.draft.id ? () => setDeleting(editing.draft) : undefined} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog open={deleting !== null} title="Supprimer ce risque ?" message="Ses contrôles restent audités, mais ne seront plus à examiner en premier pour ce risque." confirmLabel="Supprimer" variant="danger" busy={actions.saving}
        onConfirm={() => { if (deleting?.id) void remove(deleting.id) }} onClose={() => setDeleting(null)} />
      {promoting && <PromoteRiskModal risk={promoting} onClose={() => setPromoting(null)} onDone={onPromoted} />}
    </div>
  )
}
