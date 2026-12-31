import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { ROW_BUTTON, TAG } from '../../scoping/formStyles'
import type { AnswerState } from './independenceState'

interface MemberRowProps {
  name: string
  role: string
  state: AnswerState
  detail: string
  /** Ligne de la personne connectée. */
  mine: boolean
  /** Aucun autre responsable ne peut décider pour cette personne. */
  alone: boolean
  asked: boolean
  busy: boolean
  canEdit: boolean
  onAsk: () => void
  onAnswer: () => void
  onDecide: () => void
}

const STATES: Record<AnswerState, { label: string; tone: string }> = {
  to_decide: { label: 'Lien signalé', tone: 'bg-red-50 text-red-700' },
  waiting: { label: 'Réponse attendue', tone: 'bg-gold-200 text-gray-900' },
  decided: { label: 'Décision prise', tone: 'bg-gray-100 text-gray-700' },
  none: { label: 'Aucun lien', tone: 'bg-forest-50 text-forest-900' },
}

export function MemberRow({ name, role, state, detail, mine, alone, asked, busy, canEdit, onAsk, onAnswer, onDecide }: MemberRowProps): JSX.Element {
  return (
    <li className="flex flex-wrap items-center gap-3 py-3.5">
      <div className="min-w-0 flex-1 basis-60 text-[13px]">
        <p className="font-semibold text-gray-900">{name} <span className={`${TAG} ml-1 ${STATES[state].tone}`}>{STATES[state].label}</span></p>
        <p className="whitespace-pre-line text-gray-700 [overflow-wrap:anywhere]">{role}. {detail}</p>
        {mine && state === 'to_decide' && <p className="text-gray-700">{alone ? 'Ajoutez un second responsable à la mission : vous ne décidez pas de votre propre cas.' : 'L’autre responsable de la mission doit décider.'}</p>}
      </div>
      {canEdit && mine && <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON}`} onClick={onAnswer}>{state === 'waiting' ? 'Répondre' : 'Modifier ma réponse'}</button>}
      {canEdit && !mine && state === 'to_decide' && <button type="button" className={`${PRIMARY_BUTTON} ${ROW_BUTTON}`} aria-label={`Décider pour ${name}`} onClick={onDecide}>Décider</button>}
      {canEdit && !mine && state === 'waiting' && <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON}`} disabled={busy} aria-label={`${asked ? 'Relancer' : 'Demander à'} ${name}`} onClick={onAsk}>{asked ? 'Relancer' : 'Demander'}</button>}
    </li>
  )
}
