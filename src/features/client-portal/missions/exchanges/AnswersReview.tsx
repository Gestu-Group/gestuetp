import { useState } from 'react'
import { SECONDARY } from './exchangeSections'
import { answerAuthor, answerText, canEdit, isAnswered, type Answer } from './questionnaireAnswers'
import type { Question } from '../../../../types/database.types'

const FIRST = 20

interface Props {
  questions: Question[]
  answers: Map<string, Answer>
  readOnly: boolean
  onOpen: (code: string) => void
}

/** Toutes les questions et ce qui a été répondu. */
export function AnswersReview({ questions, answers, readOnly, onOpen }: Props): JSX.Element {
  const [all, setAll] = useState(false)
  const shown = all ? questions : questions.slice(0, FIRST)
  const hidden = questions.length - shown.length

  return (
    <section className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-200">
        <h3 id="reponses-titre" tabIndex={-1} className="text-[15px] font-bold text-gray-900 outline-none">Vos réponses</h3>
        <p className="text-[13.5px] text-gray-600">L&apos;équipe d&apos;audit les voit au fur et à mesure.{!readOnly && ' Vous pouvez modifier celles que vous avez données.'}</p>
      </div>
      <ul className="divide-y divide-gray-200">
        {shown.map((q) => {
          const answer = answers.get(q.code)
          const done = answer && isAnswered(answer) && answer.value
          return (
            <li key={q.code} className="px-4 py-3 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-[13.5px] text-gray-600 break-words">{q.text}</p>
                <p className={`text-[14px] font-semibold whitespace-pre-wrap break-words ${done ? 'text-gray-900' : 'text-amber-800'}`}>{done ? answerText(done) : 'À compléter'}</p>
                {answer && <p className="text-[13px] text-gray-600">{done ? answerAuthor(answer) : 'Indiqué « Je ne sais pas »'}</p>}
              </div>
              {!readOnly && canEdit(answer) && (
                <button type="button" onClick={() => onOpen(q.code)} className={`${SECONDARY} self-start`}>{done ? 'Modifier' : 'Répondre'}<span className="sr-only"> : {q.text}</span></button>
              )}
            </li>
          )
        })}
      </ul>
      {hidden > 0 && (
        <div className="px-4 py-3 border-t border-gray-200"><button type="button" onClick={() => setAll(true)} className={SECONDARY}>Afficher les {hidden} autres questions</button></div>
      )}
    </section>
  )
}
