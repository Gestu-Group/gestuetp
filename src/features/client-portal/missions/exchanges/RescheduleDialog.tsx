import { useState } from 'react'
import { Modal } from '../../../../components/ui/Modal'
import { interviewWhen, type ClientInterview } from '../interviews'
import { callPortal } from '../sendClientFiles'
import { PRIMARY, SECONDARY } from './exchangeSections'

interface Props {
  interview: ClientInterview
  onClose: () => void
  onSent: () => void
}

export function RescheduleDialog({ interview, onClose, onSent }: Props): JSX.Element {
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const submit = async (): Promise<void> => {
    if (!message.trim()) { setProblem('Indiquez les horaires qui vous conviennent.'); return }
    setProblem(null)
    setSending(true)
    const { error } = await callPortal('request-interview-change', { interview_id: interview.id, message: message.trim() })
    setSending(false)
    if (error) setProblem(error)
    else onSent()
  }

  return (
    <Modal open onClose={onClose} title="Demander un autre horaire">
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <div className="text-[13.5px] text-gray-600">
          <p className="font-semibold text-gray-900 break-words">{interview.title}</p>
          <p>{interviewWhen(interview)}</p>
        </div>
        <div>
          <label htmlFor="autre-horaire" className="block text-[13.5px] font-semibold text-gray-900 mb-1">Quels horaires vous conviennent ?</label>
          <textarea id="autre-horaire" rows={4} maxLength={1000} value={message} disabled={sending} onChange={(e) => setMessage(e.target.value)} aria-describedby="autre-horaire-aide"
            className="w-full px-3 py-2 rounded-lg border border-gray-400 text-[14px]" />
          <p id="autre-horaire-aide" className="text-[13px] text-gray-600">Par exemple : jeudi 14 janvier entre 9 h et 12 h. L&apos;entretien reste prévu tant que l&apos;équipe d&apos;audit ne l&apos;a pas déplacé.</p>
        </div>
        {problem && <p role="alert" className="text-[13px] font-semibold text-[#A93226]">{problem}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} disabled={sending} className={SECONDARY}>Annuler</button>
          <button type="submit" disabled={sending} className={PRIMARY}>{sending ? 'Envoi en cours' : 'Envoyer la demande'}</button>
        </div>
      </form>
    </Modal>
  )
}
