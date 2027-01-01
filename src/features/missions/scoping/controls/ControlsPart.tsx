import { useMemo, useState } from 'react'
import { useToast } from '../../../../hooks/useToast'
import type { DomainWithControls } from '../../../frameworks/useFrameworkDetail'
import { useCadrageScopeSuggestions } from '../useCadrageScopeSuggestions'
import type { ScopingActions } from '../useScopingActions'
import type { ScopeExclusion } from '../useScopingData'
import { AuditedControls } from './AuditedControls'
import { controlIndex } from './controlIndex'
import { ExcludeDialog, type ExcludeTarget } from './ExcludeDialog'
import { ExcludedControls } from './ExcludedControls'
import { ExclusionSuggestion } from './ExclusionSuggestion'

interface ControlsPartProps {
  missionId: string
  domains: DomainWithControls[]
  exclusions: ScopeExclusion[]
  actions: ScopingActions
  /** Faux dès la revue interne : la base refuse alors tout changement. */
  canEdit: boolean
  showPortal: boolean
  /** Suggestions écartées depuis l'ouverture du cadrage. */
  kept: Set<string>
  onKeep: (controlId: string) => void
}

/** Partie « Contrôles » : ce qui est audité, et pourquoi le reste ne l'est pas. */
export function ControlsPart({ missionId, domains, exclusions, actions, canEdit, showPortal, kept, onKeep }: ControlsPartProps): JSX.Element {
  const toast = useToast()
  const [target, setTarget] = useState<ExcludeTarget | null>(null)
  const controls = useMemo(() => controlIndex(domains), [domains])
  const excluded = useMemo(() => new Set(exclusions.map((e) => e.control_id)), [exclusions])
  const suggestions = useCadrageScopeSuggestions(missionId)
  const waiting = canEdit ? suggestions.flatMap((s) => {
    const control = controls.get(s.control_id)
    return control && !excluded.has(control.id) && !kept.has(control.id) ? [{ ...s, control, reason: `Réponse au questionnaire. ${s.question_text} « ${s.answer} »`.slice(0, 900) }] : []
  }) : []
  const first = waiting[0]

  const exclude = async (id: string, reason: string, fromClient: boolean): Promise<string | null> => {
    const refusal = await actions.exclude(id, reason, fromClient)
    if (!refusal) toast.success('Contrôle exclu')
    return refusal
  }
  const include = async (e: ScopeExclusion): Promise<void> => {
    const refusal = await actions.include(e.id)
    if (refusal) toast.error(refusal)
    else toast.success('Contrôle remis dans l’audit')
  }

  return (
    <div className="space-y-4">
      {!canEdit && <p className="rounded-xl border border-gray-300 bg-white p-4 text-[13px] text-gray-800">La revue a commencé : les contrôles audités ne changent plus.</p>}
      {first && (
        <ExclusionSuggestion control={first.control} question={first.question_text} answer={first.answer} reason={first.reason} others={waiting.length - 1} showPortal={showPortal} disabled={actions.saving}
          onExclude={() => void exclude(first.control.id, first.reason, true).then((refusal) => { if (refusal) toast.error(refusal) })}
          onChangeReason={() => setTarget({ ...first.control, reason: first.reason, fromClientAnswer: true })}
          onKeep={() => onKeep(first.control.id)} />
      )}
      <ExcludedControls exclusions={exclusions} controls={controls} canEdit={canEdit} saving={actions.saving} onInclude={(e) => void include(e)} />
      <AuditedControls domains={domains} excluded={excluded} suggested={new Set(waiting.map((s) => s.control.id))} canEdit={canEdit} onExclude={(c) => setTarget({ id: c.id, code: c.code, name: c.name, fromClientAnswer: false })} />
      {target && <ExcludeDialog target={target} saving={actions.saving} onExclude={(reason) => exclude(target.id, reason, target.fromClientAnswer)} onClose={() => setTarget(null)} />}
    </div>
  )
}
