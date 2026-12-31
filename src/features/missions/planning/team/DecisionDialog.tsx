import { useState, type FormEvent } from 'react'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { Modal } from '../../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { plural } from '../../../../lib/plural'
import { supabase } from '../../../../lib/supabase'
import type { IndependenceDecisionKind, MissionIndependence } from '../../../../types/database.types'
import { suggestControls, type ControlInfo } from '../../scoping/controls/controlIndex'
import { AREA, CHECK, HINT, INPUT, LABEL } from '../../scoping/formStyles'
import type { Assignee } from '../programme/planningModel'
import { FAILED, REFUSED } from './independenceState'

interface DecisionDialogProps {
  missionId: string
  name: string
  answer: MissionIndependence
  /** Contrôles confiés à cette personne. */
  controls: ControlInfo[]
  /** Contrôles déjà soumis : ils gardent leur auditeur. */
  submitted: Set<string>
  people: Assignee[]
  /** Le chef de mission et l'associé ne se retirent pas ici. */
  removable: boolean
  onClose: () => void
  onDecided: () => void
}

export function DecisionDialog({ missionId, name, answer, controls, submitted, people, removable, onClose, onDecided }: DecisionDialogProps): JSX.Element {
  const [decision, setDecision] = useState<IndependenceDecisionKind | null>(null)
  // Contrôles dont le nom rappelle le lien décrit : cochés d'avance, le responsable confirme.
  const [picked, setPicked] = useState(() => suggestControls(answer.details ?? '', controls.filter((c) => !submitted.has(c.id)), controls.length).map((c) => c.id))
  const [target, setTarget] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!decision) { setError('Choisissez une décision.'); return }
    if (decision === 'reassign' && (picked.length === 0 || !target)) { setError('Choisissez les contrôles et la personne qui les reprend.'); return }
    if (decision === 'keep' && !reason.trim()) { setError('Expliquez pourquoi le risque est acceptable.'); return }
    setBusy(true)
    setError(null)
    const { data, error: failure } = await supabase.rpc('decide_independence', {
      p_mission_id: missionId, p_user_id: answer.user_id, p_answered_at: answer.answered_at ?? '', p_decision: decision, p_reason: reason.trim() || null,
      p_control_ids: decision === 'reassign' ? picked : [], p_replacement_id: decision === 'reassign' ? target : null,
    })
    setBusy(false)
    if (failure || data !== 'ok') {
      console.error('decide_independence:', failure?.message ?? data)
      setError(REFUSED[String(data)] ?? FAILED)
      return
    }
    onDecided()
  }

  const choice = (value: IndependenceDecisionKind, label: string, hint: string): JSX.Element => (
    <label className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 text-[13px] ${decision === value ? 'border-forest-700 bg-forest-50' : 'border-gray-300'}`}>
      <input type="radio" name="decision" className="mt-0.5 h-5 w-5 shrink-0 accent-forest-700" checked={decision === value} onChange={() => setDecision(value)} />
      <span><span className="block font-medium text-gray-900">{label}</span><span className="block text-gray-600">{hint}</span></span>
    </label>
  )

  return (
    <Modal open onClose={onClose} title={`Lien signalé par ${name}`}>
      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
        <p className="whitespace-pre-line text-[13px] text-gray-800 [overflow-wrap:anywhere]">« {answer.details} »</p>
        <fieldset className="space-y-2.5"><legend className={LABEL}>Votre décision</legend>
          {controls.some((c) => !submitted.has(c.id)) && choice('reassign', 'Confier des contrôles à une autre personne', `${name} garde ses autres contrôles.`)}
          {choice('keep', 'Garder l’affectation', 'Expliquez pourquoi le risque est acceptable.')}
          {removable && choice('remove', `Retirer ${name} de la mission`, controls.length > 0 ? `${plural(controls.length, 'contrôle lui est confié', 'contrôles lui sont confiés')} : ceux qui ne sont pas soumis seront à affecter de nouveau.` : 'Aucun contrôle ne lui est confié.')}
        </fieldset>
        {decision === 'reassign' && <>
          <fieldset><legend className={LABEL}>Contrôles concernés</legend><p className={HINT}>{plural(picked.length, 'contrôle choisi', 'contrôles choisis')} sur {controls.length}</p>
            <div className="mt-1 max-h-52 overflow-y-auto rounded-lg border border-gray-300 px-3" tabIndex={0} role="group" aria-label="Contrôles">
              {controls.map((c) => <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] text-gray-900"><input type="checkbox" className={CHECK} disabled={submitted.has(c.id)} checked={picked.includes(c.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((p) => p !== c.id))} /><span>{c.name} <span className="text-gray-600">{c.code}{submitted.has(c.id) && ', déjà soumis'}</span></span></label>)}
            </div>
          </fieldset>
          <div><label htmlFor="decision-personne" className={LABEL}>Nouvelle personne</label>
            <select id="decision-personne" className={INPUT} value={target} onChange={(e) => setTarget(e.target.value)}><option value="">Choisir</option>{people.filter((p) => p.id !== answer.user_id).map((p) => <option key={p.id} value={p.id}>{p.name}, {plural(p.load, 'contrôle', 'contrôles')}</option>)}</select></div>
        </>}
        {decision && <div><label htmlFor="decision-motif" className={LABEL}>{decision === 'keep' ? 'Motif' : 'Motif (facultatif)'}</label><textarea id="decision-motif" rows={3} maxLength={2000} className={AREA} value={reason} onChange={(e) => setReason(e.target.value)} /></div>}
        <p className={HINT}>{name} sera prévenu de la décision. Le motif reste visible de cette personne et des responsables de la mission.</p>
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={onClose}>Annuler</button>
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={busy}>{busy ? 'Enregistrement...' : 'Enregistrer la décision'}</button>
        </div>
      </form>
    </Modal>
  )
}
