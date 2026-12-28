import { useState } from 'react'
import { Check, Sparkles, PartyPopper } from 'lucide-react'
import { AnswerInput } from './AnswerInput'
import { useSaveAnswer, type AnswerValue } from './useSaveAnswer'
import type { Question } from '../../../types/database.types'

interface Props {
  questions: Question[]
  instanceId: string
  userId: string | null
  readOnly: boolean
  /** Appelé après persistance réussie d'une réponse, pour rafraîchir le compteur parent. */
  onAnswered?: (questionCode: string) => void
}

interface ChatMessage {
  role: 'ai' | 'user'
  content: string
}

export function SmartConversation({ questions, instanceId, userId, readOnly, onAnswered }: Props): JSX.Element {
  const [currentIdx, setCurrentIdx] = useState(0)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [completed, setCompleted] = useState(false)
  const { saving, saveError, save } = useSaveAnswer(instanceId, userId)

  const currentQuestion = questions[currentIdx] ?? null
  const remaining = questions.length - currentIdx

  const submit = async (value: AnswerValue | null): Promise<void> => {
    if (!currentQuestion || !(await save(currentQuestion.code, value))) return
    if (value !== null) onAnswered?.(currentQuestion.code)
    const shown = value === null ? 'Je ne sais pas' : Array.isArray(value) ? value.join(', ') : value
    setMessages((prev) => [...prev, { role: 'ai', content: currentQuestion.text }, { role: 'user', content: shown }])
    if (currentIdx + 1 < questions.length) setCurrentIdx((i) => i + 1)
    else setCompleted(true)
  }

  if (questions.length === 0) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-8 text-center">
        <div className="flex justify-center mb-3"><Check size={24} className="text-green-600" /></div>
        <p className="text-sm font-semibold">Toutes les questions ont une r&eacute;ponse !</p>
        <p className="text-xs text-gray-400 mt-1">Consultez l&rsquo;onglet &laquo; Mon radar &raquo; pour voir votre maturit&eacute;.</p>
      </div>
    )
  }

  if (completed) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-8 text-center">
        <div className="flex justify-center mb-3"><PartyPopper size={28} className="text-gold-500" /></div>
        <p className="text-sm font-semibold mb-1">Questionnaire termin&eacute; !</p>
        <p className="text-xs text-gray-400">Vos r&eacute;ponses ont &eacute;t&eacute; enregistr&eacute;es. L&rsquo;&eacute;quipe d&rsquo;audit peut les consulter.</p>
      </div>
    )
  }

  return (
    <div className="flex gap-4">
      {/* Chat area */}
      <div className="flex-1">
        {/* Previous messages */}
        {messages.map((msg, i) => (
          <div key={i} className={`flex gap-2.5 mb-3 ${msg.role === 'user' ? 'justify-end' : ''}`}>
            {msg.role === 'ai' && (
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-forest-700 to-forest-500 flex items-center justify-center shrink-0">
                <Sparkles size={15} className="text-white" />
              </div>
            )}
            <div className={`max-w-[80%] rounded-xl p-3 text-xs leading-relaxed ${
              msg.role === 'ai'
                ? 'bg-white border border-gray-200 rounded-tl-none text-gray-700'
                : 'bg-forest-700 text-white rounded-tr-none'
            }`}>
              {msg.content}
            </div>
          </div>
        ))}

        {/* Current question */}
        {currentQuestion && (
          <div className="flex gap-2.5 mb-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-forest-700 to-forest-500 flex items-center justify-center shrink-0">
              <span className="text-white text-sm">&#10024;</span>
            </div>
            <div className="flex-1">
              <div className="bg-white border border-gray-200 rounded-xl rounded-tl-none p-4">
                <p className="text-xs text-gray-700 leading-relaxed font-medium">{currentQuestion.text}</p>
                {currentQuestion.description && (
                  <p className="text-[10px] text-gray-400 mt-2">{currentQuestion.description}</p>
                )}
              </div>
              <AnswerInput key={currentQuestion.code} question={currentQuestion} disabled={readOnly || saving} onSubmit={(v) => void submit(v)} />

              {saveError && (
                <p className="mt-2 text-[11px] text-red-600">{saveError}</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mini sidebar */}
      <div className="hidden w-44 shrink-0 sm:block">
        <div className="bg-white border border-gray-200 rounded-xl p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-2">Progression</p>
          <p className="text-xs text-gray-700 font-medium">{remaining} question{remaining > 1 ? 's' : ''} restante{remaining > 1 ? 's' : ''}</p>
          <div className="h-1.5 bg-gray-100 rounded-full mt-2">
            <div className="h-1.5 bg-forest-500 rounded-full transition-all" style={{ width: `${((currentIdx) / questions.length) * 100}%` }} />
          </div>
        </div>
      </div>
    </div>
  )
}
