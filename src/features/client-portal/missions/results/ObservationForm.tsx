import { useRef, useState } from 'react'
import { Paperclip, X } from 'lucide-react'
import { humanSize, MAX_FILE_SIZE_BYTES } from '../../../missions/uploadValidation'
import { useSendObservation, type NewObservation } from './useSendObservation'

const MAX = 2000
const SECONDARY = 'w-full px-4 py-2.5 rounded-lg border border-gray-400 bg-white text-gray-900 text-[14px] font-semibold hover:border-forest-700 disabled:opacity-60'
const KINDS = [
  { key: 'reconsider', label: 'Demander que ce constat soit reconsidéré', text: 'L\'équipe examine votre retour et peut modifier sa conclusion.' },
  { key: 'reserve', label: 'Émettre une réserve', text: 'Votre désaccord figure dans le rapport, même si la conclusion ne change pas.' },
] as const

interface Props {
  assessmentId: string
  /** Une réserve engage l'organisation : elle demande le rôle « Approbateur ». */
  canReserve: boolean
  approverTerm: string
  onSent: () => void
}

function fileProblem(file: File): string | null {
  if (!file.name.toLowerCase().endsWith('.pdf')) return 'Joignez un document PDF.'
  if (file.size === 0) return 'Ce document est vide.'
  return file.size > MAX_FILE_SIZE_BYTES ? 'Ce document dépasse 32 Mo.' : null
}

export function ObservationForm({ assessmentId, canReserve, approverTerm, onSent }: Props): JSX.Element {
  const [kind, setKind] = useState<NewObservation['kind']>('reconsider')
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [problem, setProblem] = useState<{ on: 'text' | 'file'; message: string } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const { sending, error, send } = useSendObservation()

  const pick = (picked: File | undefined): void => {
    if (input.current) input.current.value = ''
    if (!picked) return
    const refusal = fileProblem(picked)
    setProblem(refusal ? { on: 'file', message: refusal } : null)
    if (!refusal) setFile(picked)
  }
  const submit = async (): Promise<void> => {
    if (!text.trim()) { setProblem({ on: 'text', message: 'Écrivez votre explication avant d\'envoyer.' }); area.current?.focus(); return }
    setProblem(null)
    if (await send(assessmentId, { kind, text, file })) onSent()
  }

  return (
    <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <fieldset disabled={sending} className="space-y-2 min-w-0">
        <legend className="mb-2 text-[13.5px] font-semibold text-gray-900">Que souhaitez-vous faire ?</legend>
        {KINDS.map((k) => {
          const locked = k.key === 'reserve' && !canReserve
          return (
            <label key={k.key} className={`flex items-start gap-2.5 rounded-lg border p-3 ${locked ? 'bg-gray-50 border-gray-300' : 'cursor-pointer'} ${kind === k.key ? 'border-forest-700 ring-1 ring-forest-700' : 'border-gray-400'}`}>
              <input type="radio" name="observation" checked={kind === k.key} disabled={locked} onChange={() => setKind(k.key)} className="mt-0.5 h-4 w-4 shrink-0 accent-forest-700" />
              <span className="min-w-0 text-[13px]"><span className="block font-semibold text-gray-900">{k.label}</span><span className="block text-gray-700">{locked ? `Réservé au rôle « ${approverTerm} ».` : k.text}</span></span>
            </label>
          )
        })}
      </fieldset>
      <div>
        <label htmlFor="observation-texte" className="block text-[13.5px] font-semibold text-gray-900 mb-1.5">Votre explication</label>
        <textarea ref={area} id="observation-texte" rows={5} maxLength={MAX} required value={text} disabled={sending} aria-invalid={problem?.on === 'text'}
          aria-describedby={problem?.on === 'text' ? 'observation-erreur' : undefined}
          onChange={(e) => setText(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-400 bg-white text-[14px]" />
      </div>
      <div>
        <p className="text-[13.5px] font-semibold text-gray-900">Document à l&apos;appui</p>
        <p id="document-aide" className="text-[12.5px] text-gray-600 mb-2">Facultatif, un PDF de 32 Mo au plus. Seule l&apos;équipe d&apos;audit le reçoit.</p>
        <input ref={input} type="file" hidden accept=".pdf,application/pdf" aria-label="Document à l'appui" onChange={(e) => pick(e.target.files?.[0])} />
        {file ? (
          <div className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-[13px]">
            <span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900 [overflow-wrap:anywhere]">{file.name}</span><span className="text-gray-600">{humanSize(file.size)}</span></span>
            <button type="button" disabled={sending} aria-label={`Retirer ${file.name}`} onClick={() => setFile(null)} className="p-2.5 rounded-lg text-gray-700 hover:bg-gray-100"><X size={16} aria-hidden="true" /></button>
          </div>
        ) : (
          <button type="button" disabled={sending} aria-describedby="document-aide" onClick={() => input.current?.click()} className={`${SECONDARY} inline-flex items-center justify-center gap-2`}><Paperclip size={15} aria-hidden="true" /> Joindre un document</button>
        )}
      </div>
      {problem && <p id="observation-erreur" role="alert" className="text-[13px] font-semibold text-[#A93226]">{problem.message}</p>}
      {error && (
        <div role="alert" className="rounded-lg bg-red-50 border border-red-200 p-3 text-[13px] text-[#A93226]">
          <p className="font-semibold">Votre observation n&apos;est pas partie</p><p>Votre texte est conservé. {error}</p>
        </div>
      )}
      <button type="submit" disabled={sending} className="w-full px-4 py-2.5 rounded-lg bg-forest-700 text-white text-[14px] font-semibold hover:bg-forest-900 disabled:opacity-60">
        {sending ? 'Envoi en cours' : error ? 'Réessayer l\'envoi' : 'Envoyer l\'observation'}
      </button>
    </form>
  )
}
