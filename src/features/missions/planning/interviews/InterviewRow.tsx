import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { plural } from '../../../../lib/plural'
import type { InterviewRescheduleRequest, InterviewStatus } from '../../../../types/database.types'
import { TEXT_LINK } from '../../frame/frameStyles'
import { ROW_BUTTON, TAG } from '../../scoping/formStyles'
import type { PlannedInterview } from '../usePlanningData'
import { INTERVIEW_STATUS, interviewSlot } from './interviewLabels'
import { RescheduleRequestNote } from './RescheduleRequestNote'

interface InterviewRowProps {
  interview: PlannedInterview
  people: string
  auditor: string | undefined
  /** Contrôles couverts et toujours audités. */
  covered: number
  request: InterviewRescheduleRequest | undefined
  canEdit: boolean
  busy: boolean
  onEdit: () => void
  /** Lecture des notes quand la mission ne se modifie plus. */
  onRead: () => void
  onStatus: (status: InterviewStatus) => void
  onAsk: (what: 'cancel' | 'delete') => void
  onKeep: () => Promise<string | null>
}

export function InterviewRow({ interview, people, auditor, covered, request, canEdit, busy, onEdit, onRead, onStatus, onAsk, onKeep }: InterviewRowProps): JSX.Element {
  const status = request ? { label: 'Autre horaire demandé', tone: 'bg-gold-200 text-gray-900' } : INTERVIEW_STATUS[interview.status]
  const link = `${TEXT_LINK} min-h-11 disabled:opacity-50`
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-60 text-[13px]">
          <p className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{interviewSlot(interview)} : {interview.title} <span className={`${TAG} ml-1 ${status.tone}`}>{status.label}</span></p>
          <p className="text-gray-700 [overflow-wrap:anywhere]">{people || 'Aucun interlocuteur choisi'}{auditor && `, avec ${auditor}`}{interview.location && `. ${interview.location}`}</p>
          <p className="text-gray-600">{covered > 0 ? plural(covered, 'contrôle couvert', 'contrôles couverts') : 'Aucun contrôle relié'}{interview.notes?.trim() ? '. Notes saisies' : ''}</p>
        </div>
        {canEdit && <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON}`} aria-label={`Modifier l’entretien ${interview.title}`} onClick={onEdit}>Modifier</button>}
        {!canEdit && interview.notes?.trim() && <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON}`} aria-label={`Voir les notes de l’entretien ${interview.title}`} onClick={onRead}>Voir les notes</button>}
      </div>
      {request && canEdit && <RescheduleRequestNote request={request} onMove={onEdit} onKeep={onKeep} />}
      {canEdit && (
        <div className="mt-1 flex flex-wrap gap-x-5">
          {interview.status === 'scheduled' && <>
            <button type="button" className={link} disabled={busy} onClick={() => onStatus('completed')}>Marquer terminé</button>
            <button type="button" className={link} disabled={busy} onClick={() => onStatus('rescheduled')}>Reporter</button>
            <button type="button" className={link} disabled={busy} onClick={() => onAsk('cancel')}>Annuler l&rsquo;entretien</button>
          </>}
          {interview.status !== 'scheduled' && <button type="button" className={link} disabled={busy} onClick={() => onAsk('delete')}>Supprimer</button>}
        </div>
      )}
    </li>
  )
}
