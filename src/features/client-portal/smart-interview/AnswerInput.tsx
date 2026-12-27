import { useState, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import type { Question } from '../../../types/database.types'
import type { AnswerValue } from './useSaveAnswer'

interface AnswerInputProps {
  question: Question
  disabled: boolean
  /** null : « Je ne sais pas ». */
  onSubmit: (value: AnswerValue | null) => void
}

/** Zone de réponse selon le type de question. À monter avec key={question.code}. */
export function AnswerInput({ question, disabled, onSubmit }: AnswerInputProps): JSX.Element {
  const [picked, setPicked] = useState<string[]>([])
  const options = question.options ?? []
  const type = question.question_type
  const isMultiple = type === 'multiple_choice' && options.length > 0

  const toggle = (option: string): void =>
    setPicked((prev) => (prev.includes(option) ? prev.filter((o) => o !== option) : [...prev, option]))

  return (
    <div className="mt-3">
      {isMultiple && <p className="text-[11px] text-gray-500 mb-2">Plusieurs réponses possibles, puis validez.</p>}
      <div className="flex gap-2 flex-wrap">
        {type === 'boolean' && (
          <>
            <ResponseChip label="Oui" icon={<Check size={12} />} onClick={() => onSubmit('Oui')} disabled={disabled} />
            <ResponseChip label="Non" icon={<X size={12} />} onClick={() => onSubmit('Non')} disabled={disabled} />
          </>
        )}
        {type === 'single_choice' && options.map((option) => (
          <ResponseChip key={option} label={option} onClick={() => onSubmit(option)} disabled={disabled} />
        ))}
        {isMultiple && options.map((option) => (
          <ResponseChip key={option} label={option} active={picked.includes(option)} onClick={() => toggle(option)} disabled={disabled} />
        ))}
        {isMultiple && (
          <button type="button" onClick={() => onSubmit(options.filter((o) => picked.includes(o)))} disabled={disabled || picked.length === 0}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-forest-700 text-white hover:bg-forest-900 disabled:opacity-50 transition-colors">
            Valider{picked.length > 0 ? ` (${picked.length})` : ''}
          </button>
        )}
        <ResponseChip label="Je ne sais pas" onClick={() => onSubmit(null)} disabled={disabled} skip />
      </div>
      {(type === 'text' || options.length === 0) && <FreeTextInput onSubmit={onSubmit} disabled={disabled} />}
    </div>
  )
}

function ResponseChip({ label, icon, onClick, disabled, active, skip }: {
  label: string; icon?: ReactNode; onClick: () => void; disabled: boolean; active?: boolean; skip?: boolean
}): JSX.Element {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} disabled={disabled}
      className={`px-4 py-2 rounded-xl text-xs font-medium transition-colors disabled:opacity-50 inline-flex items-center gap-1 ${
        skip ? 'border border-dashed border-gray-200 text-gray-300 hover:border-gray-400' :
        active ? 'border-2 border-forest-300 bg-forest-50 text-forest-700 hover:bg-forest-100' :
        'border-2 border-gray-200 text-gray-700 hover:border-forest-300 hover:bg-forest-50'
      }`}>
      {icon}{label}
    </button>
  )
}

function FreeTextInput({ onSubmit, disabled }: { onSubmit: (v: string) => void; disabled: boolean }): JSX.Element {
  const [text, setText] = useState('')
  return (
    <div className="flex gap-2 mt-2">
      <input value={text} onChange={(e) => setText(e.target.value)}
        placeholder="Tapez votre r&eacute;ponse..."
        className="flex-1 px-3 py-2.5 border border-gray-200 rounded-xl text-xs outline-none focus:border-forest-500"
        disabled={disabled}
        onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { onSubmit(text.trim()) } }}
      />
      <button onClick={() => { if (text.trim()) { onSubmit(text.trim()) } }} disabled={disabled || !text.trim()}
        className="px-4 py-2.5 bg-forest-700 text-white rounded-xl text-xs font-semibold hover:bg-forest-900 transition-colors disabled:opacity-50">
        Envoyer
      </button>
    </div>
  )
}
