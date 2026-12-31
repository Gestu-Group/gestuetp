import { longDate } from '../../frame/missionDates'
import { isUnfavorable } from '../right-rail/cadrageHint'
import type { CadrageAnswer } from '../right-rail/useControlContext'
import type { InterviewNoteSnippet } from '../right-rail/useInterviewNotesForControl'

const LIST = 'space-y-3 text-[13px] text-gray-900 [overflow-wrap:anywhere]'

function answerText(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non'
  if (Array.isArray(value)) return value.length > 0 ? value.join(', ') : 'Sans réponse'
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') return value.trim() || 'Sans réponse'
  return value ? JSON.stringify(value) : 'Sans réponse'
}

/** Réponses du questionnaire de cadrage reliées à ce contrôle. */
export function ClientAnswers({ answers }: { answers: CadrageAnswer[] }): JSX.Element {
  return (
    <ul className={LIST}>
      {answers.map((a) => (
        <li key={a.question_id}>
          <p className="text-gray-700">{a.question_text || a.question_code}</p>
          <p className="font-semibold">{answerText(a.response_value)}</p>
          {isUnfavorable(a) && <p className="text-red-700">Réponse différente de celle attendue.</p>}
        </li>
      ))}
    </ul>
  )
}

export function InterviewNotes({ notes }: { notes: InterviewNoteSnippet[] }): JSX.Element {
  return (
    <ul className={LIST}>
      {notes.map((n) => (
        <li key={`${n.interview_id}-${n.topic_id}`}>
          <p className="font-semibold">{n.topic_name}</p>
          <p className="text-gray-700">Entretien du {longDate(n.interview_date)}</p>
          {n.summary && <p className="mt-1 whitespace-pre-wrap">{n.summary}</p>}
          {n.questions.map((q) => <p key={q.question} className="mt-1"><span className="text-gray-700">{q.question}</span> {q.response}</p>)}
        </li>
      ))}
    </ul>
  )
}
