import { useEffect, useRef, useState } from 'react'
import { PRIMARY, SECONDARY } from './exchangeSections'
import { answerAuthor, answerText, canEdit, isAnswered, type Answer, type AnswerValue } from './questionnaireAnswers'
import type { Question } from '../../../../types/database.types'

/** Saisie pas encore enregistrée. */
export interface Draft { value: AnswerValue | null; unknown: boolean }

interface Props {
  question: Question
  position: string
  answer: Answer | undefined
  readOnly: boolean
  /** Gardée quand on passe à une autre question ou rubrique. */
  draft: Draft | undefined
  onDraft: (draft: Draft) => void
  hasPrevious: boolean
  /** Vrai après un changement de question, pas à l'ouverture de la rubrique. */
  takeFocus: boolean
  /** null : « Je ne sais pas ». Faux si l'enregistrement a échoué. */
  onSave: (value: AnswerValue | null) => Promise<boolean>
  onPrevious: () => void
  onNext: () => void
}

const INPUT: Partial<Record<Question['question_type'], string>> = { number: 'number', scale_percent: 'number', date: 'date' }
const CHOICE = 'flex items-center gap-3 min-h-[44px] px-4 py-2.5 border rounded-lg cursor-pointer text-[14px] text-gray-900'
const same = (a: AnswerValue | null, b: AnswerValue | null): boolean => JSON.stringify(a) === JSON.stringify(b)

/** Une question. À monter avec key={question.code}. */
export function QuestionForm({ question, position, answer, readOnly, draft, onDraft, hasPrevious, takeFocus, onSave, onPrevious, onNext }: Props): JSX.Element {
  const type = question.question_type
  const options = type === 'boolean' ? ['Oui', 'Non'] : question.options ?? []
  const multiple = type === 'multiple_choice' && options.length > 0
  const single = !multiple && options.length > 0
  const before = answer?.value ?? null
  const [{ value, unknown }, setEntry] = useState<Draft>(draft ?? { value: before, unknown: answer !== undefined && !isAnswered(answer) })
  const [restored] = useState(draft !== undefined)
  const update = (entry: Draft): void => { setEntry(entry); onDraft(entry) }
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  // Au passage d'une question à l'autre, le clavier et la lecture d'écran suivent.
  useEffect(() => { if (takeFocus) title.current?.focus({ preventScroll: true }) }, [takeFocus])

  const editable = !readOnly && canEdit(answer)
  const picked = Array.isArray(value) ? value : []
  const choose = (option: string): void => {
    update({ unknown: false, value: multiple ? options.filter((o) => (o === option ? !picked.includes(o) : picked.includes(o))) : option })
  }

  const submit = async (): Promise<void> => {
    if (!editable) { onNext(); return }
    const clean = typeof value === 'string' ? value.trim() : value
    if (!unknown && (!clean || clean.length === 0)) { setProblem('Donnez une réponse, ou indiquez que vous ne savez pas.'); return }
    const next = unknown ? null : clean
    if (answer && !answer.prefilled && same(next, before)) { onNext(); return }
    setProblem(null)
    setSaving(true)
    const ok = await onSave(next)
    setSaving(false)
    if (ok) onNext()
    else setProblem("Votre réponse n'est pas enregistrée. Réessayez, ou rechargez la page si un collègue vient de répondre.")
  }

  return (
    <form noValidate className="bg-white border border-gray-200 rounded-xl p-4 sm:p-6 space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <div>
        <p className="text-[13px] text-gray-600">{position}</p>
        <h3 ref={title} tabIndex={-1} id="question-titre" className="mt-1 text-[17px] font-bold text-gray-900 break-words outline-none">{question.text}</h3>
        {question.description && <p className="mt-1 text-[13.5px] text-gray-600 break-words">{question.description}</p>}
        {answer && isAnswered(answer) && <p className="mt-1 text-[13px] text-gray-600">{answerAuthor(answer)}</p>}
      </div>
      {!editable ? (
        <p className="rounded-lg bg-gray-50 border border-gray-200 px-4 py-3 text-[14px] text-gray-900 whitespace-pre-wrap break-words">{before ? answerText(before) : 'Pas encore de réponse'}</p>
      ) : (
        <fieldset disabled={saving} aria-labelledby="question-titre" className="space-y-2 min-w-0">
          {(single || multiple) && <p className="text-[13px] text-gray-600">{multiple ? 'Plusieurs réponses possibles' : 'Une seule réponse'}</p>}
          {(single || multiple) && options.map((o) => {
            const on = !unknown && (multiple ? picked.includes(o) : value === o)
            return (
              <label key={o} className={`${CHOICE} ${on ? 'border-forest-700 bg-forest-50' : 'border-gray-300 hover:border-forest-700'}`}>
                <input type={multiple ? 'checkbox' : 'radio'} name="reponse" checked={on} onChange={() => choose(o)} className="shrink-0 accent-forest-700" />
                <span className="min-w-0 break-words">{o}</span>
              </label>
            )
          })}
          {!single && !multiple && INPUT[type] && (
            <input type={INPUT[type]} aria-labelledby="question-titre" value={unknown ? '' : answerText(value ?? '')} onChange={(e) => update({ value: e.target.value, unknown: false })} className="w-full px-3 py-2.5 rounded-lg border border-gray-400 text-[14px]" />
          )}
          {!single && !multiple && !INPUT[type] && (
            <textarea rows={4} aria-labelledby="question-titre" value={unknown ? '' : answerText(value ?? '')} onChange={(e) => update({ value: e.target.value, unknown: false })} className="w-full px-3 py-2.5 rounded-lg border border-gray-400 text-[14px]" />
          )}
          <label className={`${CHOICE} border-dashed ${unknown ? 'border-forest-700 bg-forest-50' : 'border-gray-400 hover:border-forest-700'}`}>
            <input type={single ? 'radio' : 'checkbox'} name="reponse" checked={unknown} onChange={() => update(single || !unknown ? { value: null, unknown: true } : { value, unknown: false })} className="shrink-0 accent-forest-700" />
            Je ne sais pas, à compléter plus tard
          </label>
        </fieldset>
      )}
      {restored && editable && <p className="text-[13px] text-gray-600">Cette saisie n&apos;était pas encore enregistrée.</p>}
      {problem && <p role="alert" className="text-[13px] font-semibold text-[#A93226]">{problem}</p>}
      <div className="flex flex-wrap gap-2 justify-between">
        <button type="button" onClick={onPrevious} disabled={!hasPrevious || saving} className={SECONDARY}>Précédente</button>
        <button type="submit" disabled={saving} className={PRIMARY}>{saving ? 'Enregistrement' : editable ? 'Enregistrer et continuer' : 'Suivante'}</button>
      </div>
      {editable && <p className="text-[13px] text-gray-600">Votre réponse est enregistrée quand vous continuez. Vous pouvez arrêter et reprendre plus tard.</p>}
    </form>
  )
}
