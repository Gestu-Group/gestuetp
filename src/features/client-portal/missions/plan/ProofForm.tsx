import { useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { humanSize } from '../../../missions/uploadValidation'
import { addProofFiles, MAX_PROOF_FILES, PROOF_ACCEPT } from './actionProof'
import { useActionProof } from './useActionProof'

interface Props {
  carId: string
  onSent: () => void
  onCancel: () => void
}

const SECONDARY = 'px-4 py-2.5 rounded-lg border border-gray-300 bg-white text-gray-900 text-[14px] font-semibold hover:border-forest-700 disabled:opacity-60'

export function ProofForm({ carId, onSent, onCancel }: Props): JSX.Element {
  const [files, setFiles] = useState<File[]>([])
  const [comment, setComment] = useState('')
  const [problems, setProblems] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const { sending, error, send } = useActionProof()

  const add = (list: FileList | null): void => {
    const next = addProofFiles(files, Array.from(list ?? []))
    setFiles(next.files)
    setProblems(next.refusals)
    if (inputRef.current) inputRef.current.value = ''
  }
  const submit = async (): Promise<void> => {
    if (files.length === 0) { setProblems(['Ajoutez au moins un fichier.']); addRef.current?.focus(); return }
    setProblems([])
    if (await send(carId, files, comment)) onSent()
  }

  return (
    <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      {error && (
        <div role="alert" className="rounded-lg bg-red-50 border border-red-200 p-3 text-[13px] text-[#A93226]">
          <p className="font-semibold">Votre preuve n&apos;est pas partie</p>
          <p>Vos fichiers et votre commentaire sont conservés. {error}</p>
        </div>
      )}
      <fieldset disabled={sending} className="min-w-0">
        <legend className="text-[13.5px] font-semibold text-gray-900">Preuve</legend>
        <p id="preuve-aide" className="text-[12.5px] text-gray-600 mb-2">
          PDF, Word, Excel, CSV, texte ou image. {MAX_PROOF_FILES} fichiers au maximum, 32 Mo chacun.
        </p>
        <ul className="space-y-2">
          {files.map((f) => (
            <li key={`${f.name}-${f.size}-${f.lastModified}`} className="flex items-center gap-3 rounded-lg border border-gray-300 px-3 py-2">
              <span className="flex-1 min-w-0">
                <span className="block text-[13.5px] font-semibold text-gray-900 break-words">{f.name}</span>
                <span className="text-[12.5px] text-gray-600">{humanSize(f.size)}, prêt à envoyer</span>
              </span>
              <button type="button" aria-label={`Retirer ${f.name}`} onClick={() => { setFiles(files.filter((x) => x !== f)); addRef.current?.focus() }}
                className="p-2 rounded-lg text-gray-600 hover:bg-gray-100"><X size={16} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
        <input ref={inputRef} type="file" multiple hidden accept={PROOF_ACCEPT} aria-label="Fichiers de la preuve" onChange={(e) => add(e.target.files)} />
        <button ref={addRef} type="button" aria-describedby="preuve-aide" onClick={() => inputRef.current?.click()} className={`${SECONDARY} w-full mt-2 inline-flex items-center justify-center gap-2`}>
          <Plus size={15} aria-hidden="true" /> Ajouter un fichier
        </button>
        {problems.length > 0 && <div role="alert" className="mt-2 text-[12.5px] font-semibold text-[#A93226] break-words">{problems.map((p) => <p key={p}>{p}</p>)}</div>}
      </fieldset>
      <div>
        <label htmlFor="preuve-commentaire" className="block text-[13.5px] font-semibold text-gray-900 mb-1.5">Un commentaire ? (facultatif)</label>
        <textarea id="preuve-commentaire" rows={3} maxLength={2000} value={comment} disabled={sending} onChange={(e) => setComment(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-gray-400 bg-white text-[14px]" />
      </div>
      <button type="submit" disabled={sending} className="w-full px-4 py-2.5 rounded-lg bg-forest-700 text-white text-[14px] font-semibold hover:bg-forest-900 disabled:opacity-60">
        {sending ? 'Envoi en cours' : error ? 'Réessayer l\'envoi' : 'Déclarer l\'action terminée'}
      </button>
      <button type="button" onClick={onCancel} disabled={sending} className={`${SECONDARY} w-full`}>Annuler</button>
      <p className="text-[12.5px] text-gray-600 leading-relaxed">Vous ne pourrez plus retirer ces fichiers après l&apos;envoi. Votre équipe et l&apos;équipe d&apos;audit de cette mission pourront les lire.</p>
    </form>
  )
}
