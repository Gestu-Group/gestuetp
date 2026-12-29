import { useState } from 'react'
import { dayLabel, isPast } from '../../../missions/evidenceStatus'
import { AnswersReview } from './AnswersReview'
import { ExchangeEmpty, ExchangeProblem } from './ExchangeProblem'
import { PRIMARY, SECONDARY } from './exchangeSections'
import { QuestionForm, type Draft } from './QuestionForm'
import { isAnswered } from './questionnaireAnswers'
import type { ClientQuestionnaireApi } from './useClientQuestionnaire'

interface Props {
  data: ClientQuestionnaireApi
  canContribute: boolean
  /** Le questionnaire se ferme au début de la revue interne. */
  open: boolean
}

export function QuestionnairePanel({ data, canContribute, open }: Props): JSX.Element {
  const { exists, questions, answers, remaining, dueDate, loading, error, refetch, save } = data
  const readOnly = !canContribute || !open
  /** Question ouverte, ou celle qui suit (« after ») ; null : relecture ; undefined : la première sans réponse. */
  const [current, setCurrent] = useState<{ code?: string; after?: string } | null | undefined>(undefined)

  const [drafts, setDrafts] = useState<Record<string, Draft | undefined>>({})
  const keepDraft = (code: string, draft?: Draft): void => setDrafts((prev) => ({ ...prev, [code]: draft }))

  if (error) {
    return <ExchangeProblem title="Le questionnaire ne se charge pas" text="Vos réponses déjà données sont enregistrées. Des questions attendent peut-être votre réponse." onRetry={refetch} />
  }
  if (loading && !exists) return <p role="status" className="p-8 text-center text-[13.5px] text-gray-600">Chargement du questionnaire</p>
  if (!exists) return <ExchangeEmpty title="Aucun questionnaire pour le moment" text="Vous serez prévenu si l'équipe d'audit vous en envoie un." />

  const firstOpen = questions.find((q) => !isAnswered(answers.get(q.code)))?.code ?? null
  // « after » se résout ici : la réponse qui vient d'être donnée peut faire apparaître une question.
  const indexOf = (code?: string | null): number => questions.findIndex((q) => q.code === code)
  const index = readOnly || current === null ? -1
    : current === undefined ? indexOf(firstOpen)
      : current.after ? (indexOf(current.after) + 1 || questions.length) : indexOf(current.code)
  const question = questions[index]
  const answered = questions.length - remaining
  const go = (to: string | null): void => {
    setCurrent(to === null ? null : { code: to })
    if (to === null) requestAnimationFrame(() => document.getElementById('reponses-titre')?.focus({ preventScroll: true }))
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-[14px] text-gray-900" aria-live="polite">
            <span className="font-bold">{answered} {answered > 1 ? 'réponses' : 'réponse'} sur {questions.length}</span>
            {open && remaining > 0 && dueDate && <span className={isPast(dueDate) ? 'font-semibold text-[#A93226]' : 'text-gray-600'}>{isPast(dueDate) ? ', en retard, à rendre avant le ' : ', à rendre avant le '}{dayLabel(dueDate)}</span>}
          </p>
          <div aria-hidden="true" className="mt-2 h-2 rounded-full bg-gray-200"><div className="h-2 rounded-full bg-forest-700" style={{ width: `${(answered / questions.length) * 100}%` }} /></div>
        </div>
        {!readOnly && (question
          ? <button type="button" onClick={() => go(null)} className={SECONDARY}>Relire mes réponses</button>
          : firstOpen && <button type="button" onClick={() => go(firstOpen)} className={PRIMARY}>Continuer le questionnaire</button>)}
      </div>
      {!open && <p className="text-[13.5px] text-gray-600">L&apos;équipe d&apos;audit prépare ses conclusions : le questionnaire est fermé. Vos réponses restent consultables.</p>}
      {!readOnly && !question && remaining === 0 && <p role="status" className="rounded-xl border border-forest-300 bg-forest-50 px-4 py-3 text-[14px] font-semibold text-forest-900">Vous avez répondu à toutes les questions.</p>}
      {question ? (
        <QuestionForm key={question.code} question={question} answer={answers.get(question.code)} readOnly={readOnly}
          position={`Question ${index + 1} sur ${questions.length}`} hasPrevious={index > 0} takeFocus={current !== undefined}
          draft={drafts[question.code]} onDraft={(draft) => keepDraft(question.code, draft)}
          onSave={async (value) => {
            const ok = await save(question.code, value)
            if (ok) keepDraft(question.code)
            return ok
          }}
          onPrevious={() => go(questions[index - 1]?.code ?? null)}
          onNext={() => setCurrent({ after: question.code })} />
      ) : <AnswersReview questions={questions} answers={answers} readOnly={readOnly} onOpen={go} />}
    </div>
  )
}
