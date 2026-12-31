import { useState, type FormEvent } from 'react'
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { Modal } from '../../../../components/ui/Modal'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { INTERVIEW_DURATION_DEFAULT } from '../../../../lib/constants'
import type { ClientContact } from '../../../../types/database.types'
import type { ControlInfo } from '../../scoping/controls/controlIndex'
import { CHECK, HINT, INPUT, LABEL } from '../../scoping/formStyles'
import { ControlPicker } from '../../scoping/risks/ControlPicker'
import { canBeAssigned, type MissionDetail, type MissionMemberRow } from '../../useMissionDetail'
import { memberName } from '../programme/planningModel'
import type { PlannedInterview } from '../usePlanningData'
import { editNotice, isNewSlot } from './interviewNotice'
import { InterviewNotes, type CRPreview } from './InterviewNotes'
import { InterviewTimeFields, type InterviewTime } from './InterviewTimeFields'
import type { InterviewsApi } from './useInterviews'

interface InterviewDialogProps {
  mission: MissionDetail
  /** Absent pour un nouvel entretien. */
  interview: PlannedInterview | null
  /** Contrôles déjà choisis à l'ouverture d'un nouvel entretien. */
  initialControls: string[]
  controls: ControlInfo[]
  /** Contrôles prioritaires sans entretien, proposés en premier. */
  uncovered: ControlInfo[]
  members: MissionMemberRow[]
  contacts: ClientContact[]
  api: InterviewsApi
  showClient: boolean
  onClose: () => void
}

export function InterviewDialog({ mission, interview, initialControls, controls, uncovered, members, contacts, api, showClient, onClose }: InterviewDialogProps): JSX.Element {
  const auditors = members.filter((m) => canBeAssigned(m) || m.user_id === interview?.auditor_id)
  const [title, setTitle] = useState(interview?.title ?? '')
  const [auditorId, setAuditorId] = useState(interview?.auditor_id ?? (auditors.length === 1 ? auditors[0].user_id : ''))
  const [actorIds, setActorIds] = useState<string[]>(interview?.actor_ids ?? [])
  const [date, setDate] = useState(interview?.scheduled_date ?? '')
  const [slot, setSlot] = useState<InterviewTime>({ time: (interview?.scheduled_time ?? '09:00').slice(0, 5), duration: interview?.duration_minutes ?? INTERVIEW_DURATION_DEFAULT, location: interview?.location ?? '' })
  // Un contrôle exclu depuis n'est plus proposé : il sort de la liste à l'enregistrement.
  const [controlIds, setControlIds] = useState(() => (interview?.control_ids ?? initialControls).filter((id) => controls.some((c) => c.id === id)))
  const [notes, setNotes] = useState(interview?.notes ?? '')
  /** Entretien reporté : l'équipe garde la même date et la confirme au client. */
  const [confirmed, setConfirmed] = useState(false)
  const [savedId, setSavedId] = useState<string | null>(interview?.id ?? null)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<CRPreview | null>(null)
  const [leaving, setLeaving] = useState(false)

  const when = { scheduled_date: date, scheduled_time: slot.time, duration_minutes: slot.duration, location: slot.location.trim() || null }
  const notice = interview ? editNotice(interview, when, confirmed) : 'scheduled'
  const auditor = members.find((m) => m.user_id === auditorId)

  const typed = JSON.stringify([title, auditorId, actorIds, when, controlIds, notes, confirmed])
  const [opened] = useState(typed)
  // Échap et la croix ferment d'abord l'aperçu, puis demandent avant d'abandonner une saisie.
  const close = (): void => {
    if (preview) setPreview(null)
    else if (typed !== opened) setLeaving(true)
    else onClose()
  }

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!title.trim() || !auditorId || !date || !slot.time) { setError('Indiquez le sujet, l’auditeur, la date et l’heure.'); return }
    setError(null)
    const { id, ok } = await api.save(savedId, {
      title: title.trim(), auditor_id: auditorId, ...when, notes: notes.trim() ? notes : null,
      // Une nouvelle date remet l'entretien reporté au calendrier du client.
      ...(notice && interview?.status === 'rescheduled' ? { status: 'scheduled' as const } : {}),
    }, { actorIds, controlIds }, notice)
    if (ok) { onClose(); return }
    setSavedId(id)
    setError('L’enregistrement est incomplet et le client n’a pas été prévenu. Réessayez.')
  }

  return (<>
    <Modal open onClose={close} title={interview ? 'Modifier l’entretien' : 'Prévoir un entretien'}>
      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
        <div><label htmlFor="entretien-sujet" className={LABEL}>Sujet</label><input id="entretien-sujet" type="text" maxLength={200} className={INPUT} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <fieldset>
          <legend className={LABEL}>Avec</legend>
          {contacts.length === 0 && <p className={HINT}>Aucun interlocuteur. Ajoutez-en dans le cadrage, partie Interlocuteurs.</p>}
          {contacts.map((c) => (
            <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] text-gray-900">
              <input type="checkbox" className={CHECK} checked={actorIds.includes(c.id)} onChange={(e) => setActorIds(e.target.checked ? [...actorIds, c.id] : actorIds.filter((a) => a !== c.id))} />
              <span>{c.name}{c.job_title && <span className="text-gray-600">, {c.job_title}</span>}</span>
            </label>
          ))}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="entretien-date" className={LABEL}>Date</label><input id="entretien-date" type="date" className={INPUT} value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div>
            <label htmlFor="entretien-auditeur" className={LABEL}>Mené par</label>
            <select id="entretien-auditeur" className={INPUT} value={auditorId} onChange={(e) => setAuditorId(e.target.value)}>
              <option value="">Choisir</option>
              {auditors.map((a) => <option key={a.user_id} value={a.user_id}>{memberName(a)}</option>)}
            </select>
          </div>
        </div>
        <InterviewTimeFields value={slot} onChange={setSlot} />
        {interview?.status === 'rescheduled' && (
          <label className="flex min-h-11 items-center gap-2.5 text-[13px] text-gray-900">
            <input type="checkbox" className={CHECK} checked={confirmed || isNewSlot(interview, when)} disabled={isNewSlot(interview, when)} onChange={(e) => setConfirmed(e.target.checked)} />
            Confirmer cette date. Sinon, l&rsquo;entretien reste reporté.
          </label>
        )}
        <ControlPicker text={title} controls={controls} value={controlIds} onChange={setControlIds} use={{
          legend: 'Contrôles couverts', hint: 'Facultatif. Les notes de l’entretien seront reprises dans chacun d’eux.', proposed: 'pour cet entretien',
          reason: 'À examiner en premier, ou proches du sujet.', empty: 'Des contrôles vous sont proposés quand les mots du sujet leur correspondent.', first: uncovered.slice(0, 5),
        }} />
        {interview && <InterviewNotes interview={interview} contact={contacts.find((c) => actorIds.includes(c.id))} auditorName={auditor ? memberName(auditor) : 'Auditeur'} missionName={mission.name}
          controlCodes={controls.filter((c) => controlIds.includes(c.id)).map((c) => c.code)} value={notes} onChange={setNotes} preview={preview} onPreview={setPreview} />}
        {error && <ErrorAlert message={error} />}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={close}>Annuler</button>
          <button type="submit" className={`${PRIMARY_BUTTON} min-h-11`} disabled={api.saving}>{api.saving ? 'Enregistrement...' : notice && showClient ? 'Enregistrer et prévenir le client' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
    <ConfirmDialog open={leaving} title="Fermer sans enregistrer ?" message="Vos modifications seront perdues." confirmLabel="Fermer sans enregistrer" cancelLabel="Continuer" onConfirm={onClose} onClose={() => setLeaving(false)} />
  </>)
}
