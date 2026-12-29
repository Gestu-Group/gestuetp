import { useState } from 'react'
import { Modal } from '../../../../components/ui/Modal'
import { PRIMARY, SECONDARY } from './exchangeSections'
import type { EvidenceDeclineReason } from '../../../../types/database.types'

const REASONS: { value: EvidenceDeclineReason; title: string; text: string }[] = [
  { value: 'inexistant', title: "Il n'existe pas", text: "L'équipe d'audit pourra le signaler comme un écart." },
  { value: 'confidentialite', title: 'Il existe, mais il est confidentiel', text: "L'équipe d'audit vous proposera une autre façon de vérifier." },
  { value: 'non_applicable', title: 'Cette demande ne nous concerne pas', text: "Expliquez pourquoi, l'équipe d'audit vérifiera." },
]

interface Props {
  name: string
  submitting: boolean
  onClose: () => void
  /** Rend un message en cas d'échec. */
  onConfirm: (reason: EvidenceDeclineReason, justification: string) => Promise<string | null>
}

export function DeclineDialog({ name, submitting, onClose, onConfirm }: Props): JSX.Element {
  const [reason, setReason] = useState<EvidenceDeclineReason | null>(null)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const required = reason === 'confidentialite' || reason === 'non_applicable'

  const submit = async (): Promise<void> => {
    if (!reason) { setProblem('Choisissez ce qui correspond à votre situation.'); return }
    if (required && !text.trim()) { setProblem('Une explication est obligatoire pour ce motif.'); return }
    setProblem(null)
    setProblem(await onConfirm(reason, text.trim()))
  }

  return (
    <Modal open onClose={onClose} title="Vous n'avez pas ce document ?">
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <p className="text-[14px] font-semibold text-gray-900 break-words">{name}</p>
        <fieldset disabled={submitting} className="space-y-2 min-w-0">
          <legend className="text-[13.5px] text-gray-700 mb-2">Que se passe-t-il ?</legend>
          {REASONS.map((r) => (
            <label key={r.value} className={`flex items-start gap-2.5 p-3 border rounded-lg cursor-pointer ${reason === r.value ? 'border-forest-700 bg-forest-50' : 'border-gray-300 hover:border-forest-700'}`}>
              <input type="radio" name="motif" checked={reason === r.value} onChange={() => setReason(r.value)} className="mt-1 accent-forest-700" />
              <span><span className="block text-[14px] font-semibold text-gray-900">{r.title}</span><span className="text-[13px] text-gray-600">{r.text}</span></span>
            </label>
          ))}
        </fieldset>
        <div>
          <label htmlFor="motif-explication" className="block text-[13.5px] font-semibold text-gray-900 mb-1">Votre explication {required ? '(obligatoire)' : '(facultative)'}</label>
          <textarea id="motif-explication" rows={3} maxLength={2000} value={text} disabled={submitting} onChange={(e) => setText(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-400 text-[14px]" />
        </div>
        {problem && <p role="alert" className="text-[13px] font-semibold text-[#A93226]">{problem}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} disabled={submitting} className={SECONDARY}>Annuler</button>
          <button type="submit" disabled={submitting} className={PRIMARY}>{submitting ? 'Envoi en cours' : "Prévenir l'équipe d'audit"}</button>
        </div>
      </form>
    </Modal>
  )
}
