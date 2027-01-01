import { useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { plural } from '../../../../lib/plural'
import { ResponseCommentThread } from '../../../questionnaire/comments/ResponseCommentThread'
import type { UseResponseCommentsReturn } from '../../../questionnaire/comments/useResponseComments'
import type { QuestionnaireResponseData } from '../../useMissionQuestionnaire'
import { AREA, LABEL, ROW_BUTTON } from '../formStyles'
import { answerOrigin, answerText } from './answers'
import { sectionLabel } from './sections'

interface QuestionRowProps {
  question: { code: string; text: string }
  response: QuestionnaireResponseData | undefined
  comments: UseResponseCommentsReturn
  showPortal: boolean
  /** Renvoie le message à afficher en cas de refus. */
  onSave: (text: string) => Promise<string | null>
}

export function QuestionRow({ question, response, comments, showPortal, onSave }: QuestionRowProps): JSX.Element {
  const answer = response ? answerText(response) : null
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [talking, setTalking] = useState(false)
  const messages = comments.countByQuestion.get(question.code) ?? 0
  const id = `reponse-${question.code}`
  const origin = response && answer !== null ? answerOrigin(response) : ''

  const save = async (): Promise<void> => {
    if (!draft?.trim()) { setError('Écrivez la réponse.'); return }
    setSaving(true)
    const refusal = await onSave(draft.trim())
    setSaving(false)
    setError(refusal)
    if (!refusal) setDraft(null)
  }

  return (
    <li className="py-4 text-[13px]">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere]">
          <p className="font-semibold text-gray-900">{question.text}</p>
          <p className="text-gray-600">{question.code}, {sectionLabel(question.code)}</p>
          {answer !== null && draft === null && <p className="mt-2 whitespace-pre-line rounded-lg bg-gray-100 p-3 text-gray-900">{answer}</p>}
          {origin && <p className="mt-1 text-gray-600">{origin}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON} gap-1.5`} aria-expanded={talking} aria-label={`${messages > 0 ? plural(messages, 'commentaire', 'commentaires') : 'Commenter'} : ${question.code}`} onClick={() => setTalking(!talking)}><MessageSquare size={15} aria-hidden="true" /> {messages > 0 ? messages : 'Commenter'}</button>
          {draft === null && <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON}`} aria-label={`${answer === null ? 'Saisir' : 'Modifier'} la réponse : ${question.code}`} onClick={() => setDraft(response?.skip_reason ? '' : answer ?? '')}>{answer === null ? 'Saisir la réponse' : 'Modifier'}</button>}
        </div>
      </div>
      {draft !== null && (
        <div className="mt-3">
          <label htmlFor={id} className={LABEL}>{showPortal ? 'Réponse saisie à la place du client' : 'Réponse'}</label>
          <textarea id={id} autoFocus rows={3} className={AREA} value={draft} onChange={(e) => setDraft(e.target.value)} />
          {error && <p role="alert" className="mt-2 font-semibold text-red-700">{error}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={`${PRIMARY_BUTTON} min-h-11`} disabled={saving} onClick={() => void save()}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
            <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} onClick={() => { setDraft(null); setError(null) }}>Annuler</button>
          </div>
        </div>
      )}
      {talking && <ResponseCommentThread variant="inline" questionCode={question.code} hook={comments} onClose={() => setTalking(false)} />}
    </li>
  )
}
