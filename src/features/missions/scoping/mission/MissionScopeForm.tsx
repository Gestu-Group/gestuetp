import { useState } from 'react'
import { AutosaveIndicator } from '../../../../components/ui/AutosaveIndicator'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { PRIMARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { SCOPE_REASONS } from '../../../../lib/constants'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { AREA, HINT, INPUT, LABEL } from '../formStyles'
import type { MissionPartProps } from './MissionPart'
import { ScopeListField } from './ScopeListField'
import { missingFromClient, periodError, SCOPE_LISTS, scopeDraftOf, type ClientLists } from './scopeDraft'
import { ScopeSourceNotice } from './ScopeSourceNotice'
import { AfterAuditSection } from './AfterAuditSection'
import { useScopeForm } from './useScopeForm'

interface MissionScopeFormProps extends MissionPartProps { lists: ClientLists; unread: boolean; onClientUpdated: () => void }

export function MissionScopeForm({ mission, visible, scope, lists, unread, onSaved, onContinue, onAskClient, onClientUpdated }: MissionScopeFormProps): JSX.Element {
  const framework = [mission.framework?.name, mission.framework?.version && `version ${mission.framework.version}`].filter(Boolean).join(', ')
  const readOnly = mission.status === 'closure'
  const { draft, set, status, lastSavedAt, refusal, saveNow } = useScopeForm(mission.id, scope, scopeDraftOf(scope, lists, framework), visible, readOnly, onSaved)
  const [leaving, setLeaving] = useState(false)
  const badPeriod = periodError(draft)

  const next = async (): Promise<void> => {
    if (readOnly) { onContinue(); return }
    setLeaving(true)
    const saved = await saveNow()
    setLeaving(false)
    if (saved) onContinue()
  }

  return (
    <div className="space-y-4">
      {readOnly && <p className="rounded-xl border border-gray-300 bg-white p-4 text-[13px] text-gray-800">La mission est clôturée : son cadrage se consulte seulement.</p>}
      <fieldset disabled={readOnly} className="min-w-0 space-y-4">
      <section className={`${CARD} space-y-4`}>
        <h2 className={CARD_TITLE}>Pourquoi cet audit</h2>
        <div className="sm:w-80">
          <label htmlFor="scope-reason" className={LABEL}>Raison de l&rsquo;audit</label>
          <select id="scope-reason" className={INPUT} value={draft.reason} onChange={(e) => set({ reason: e.target.value })}>
            <option value="">Choisissez une raison</option>
            {SCOPE_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="scope-objectives" className={LABEL}>Objectifs</label>
          <p id="scope-objectives-aide" className={HINT}>Écrivez ce qui est attendu de cette mission. Le texte ouvre la note de cadrage.</p>
          <textarea id="scope-objectives" aria-describedby="scope-objectives-aide" rows={4} maxLength={5000} className={AREA} value={draft.objectives} onChange={(e) => set({ objectives: e.target.value })} />
        </div>
        <div>
          <label htmlFor="scope-criteria" className={LABEL}>Critères d&rsquo;audit</label>
          <p id="scope-criteria-aide" className={HINT}>Les textes et règles auxquels la situation est comparée.</p>
          <textarea id="scope-criteria" aria-describedby="scope-criteria-aide" rows={2} maxLength={5000} className={AREA} value={draft.criteria} onChange={(e) => set({ criteria: e.target.value })} />
        </div>
      </section>

      <section className={`${CARD} space-y-4`}>
        <h2 className={CARD_TITLE}>Ce qui est audité</h2>
        {!readOnly && <ScopeSourceNotice missionId={mission.id} ownOrganization={mission.client_id === mission.cabinet_id} unread={unread} lists={lists} missing={missingFromClient(draft, lists)} beforeSave={saveNow} onAskClient={onAskClient} onClientUpdated={onClientUpdated} />}
        <div className="grid gap-6 md:grid-cols-3">
          {SCOPE_LISTS.map((l) => (
            <ScopeListField key={l.key} id={`scope-${l.key}`} title={l.title} addLabel={l.add} fieldLabel={l.label} known={lists[l.key]} value={draft[l.key]} onChange={(v) => set({ [l.key]: v })} />
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="scope-start" className={LABEL}>Période auditée, du</label>
            <input id="scope-start" type="date" className={INPUT} value={draft.period_start} onChange={(e) => set({ period_start: e.target.value })} />
          </div>
          <div>
            <label htmlFor="scope-end" className={LABEL}>au</label>
            <input id="scope-end" type="date" className={INPUT} min={draft.period_start || undefined} value={draft.period_end} aria-invalid={Boolean(badPeriod)} onChange={(e) => set({ period_end: e.target.value })} />
          </div>
        </div>
        {badPeriod && <p role="alert" className="text-[13px] font-semibold text-red-700">{badPeriod}</p>}
        <div>
          <label htmlFor="scope-out" className={LABEL}>Ce qui n&rsquo;est pas audité</label>
          <p id="scope-out-aide" className={HINT}>Facultatif, mais utile pour éviter une contestation.</p>
          <textarea id="scope-out" aria-describedby="scope-out-aide" rows={2} maxLength={5000} className={AREA} value={draft.out_of_scope} onChange={(e) => set({ out_of_scope: e.target.value })} />
        </div>
      </section>
      </fieldset>
      <AfterAuditSection mission={mission} visible={visible} />

      <section className={`${CARD} space-y-3`}>
        {refusal && <ErrorAlert message={refusal} />}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {!readOnly && <AutosaveIndicator status={status} lastSavedAt={lastSavedAt} onRetry={() => void saveNow()} />}
          <button type="button" className={`${PRIMARY_BUTTON} ml-auto min-h-11 w-full sm:w-auto`} disabled={leaving || Boolean(badPeriod)} onClick={() => void next()}>Continuer vers les contrôles</button>
        </div>
      </section>
    </div>
  )
}
