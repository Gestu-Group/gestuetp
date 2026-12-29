import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { humanSize } from '../../../missions/uploadValidation'
import { addProofFiles, MAX_PROOF_FILES, PROOF_ACCEPT } from '../plan/actionProof'
import { PRIMARY, SECONDARY } from './exchangeSections'
import type { RequestedDocument } from './requestedDocuments'

interface Props {
  requests: RequestedDocument[]
  busy: boolean
  onSend: (files: File[], requestId: string | null) => Promise<string | null>
  /** Appelé après les envois, même partiels. */
  onSent: (count: number) => void
}

const NONE = 'aucune'
const keyOf = (f: File): string => `${f.name}-${f.size}-${f.lastModified}`

/** Plusieurs fichiers d'un coup : rien ne part avant que chacun soit associé à une demande. */
export function FilesAssigner({ requests, busy, onSend, onSent }: Props): JSX.Element {
  const input = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [targets, setTargets] = useState<Record<string, string>>({})
  const [problems, setProblems] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const [checked, setChecked] = useState(false)

  const add = (list: FileList | null): void => {
    const next = addProofFiles(files, Array.from(list ?? []))
    setFiles(next.files)
    setProblems(next.refusals)
    if (input.current) input.current.value = ''
  }
  const reset = (): void => { setFiles([]); setTargets({}); setProblems([]); setChecked(false) }

  const submit = async (): Promise<void> => {
    if (files.some((f) => !targets[keyOf(f)])) { setChecked(true); setProblems(['Indiquez à quoi répond chaque fichier.']); return }
    setSending(true)
    const failures: string[] = []
    let left = files
    for (const target of new Set(files.map((f) => targets[keyOf(f)]))) {
      const group = files.filter((f) => targets[keyOf(f)] === target)
      const failure = await onSend(group, target === NONE ? null : target)
      if (failure) failures.push(`${group.map((f) => f.name).join(', ')} : ${failure}`)
      else left = left.filter((f) => !group.includes(f))
    }
    setSending(false)
    setChecked(false)
    // Les fichiers partis quittent la liste : un nouvel essai ne les envoie pas deux fois.
    setFiles(left)
    setProblems(failures)
    if (left.length < files.length) onSent(files.length - left.length)
  }

  const picker = <input ref={input} type="file" multiple hidden accept={PROOF_ACCEPT} aria-label="Plusieurs fichiers" onChange={(e) => add(e.target.files)} />
  const alerts = problems.length > 0 && <div role="alert" className="text-[13px] font-semibold text-[#A93226] break-words">{problems.map((p) => <p key={p}>{p}</p>)}</div>

  return (
    <section onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!sending && !busy) add(e.dataTransfer.files) }}
      className="bg-white border border-dashed border-gray-400 rounded-xl p-4 space-y-3">
      {picker}
      {files.length === 0 ? (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1">
            <h3 className="text-[14.5px] font-bold text-gray-900">Vous avez plusieurs fichiers ?</h3>
            <p className="text-[13.5px] text-gray-600">Déposez-les ici ensemble. Vous indiquerez ensuite à quelle demande chacun répond.</p>
            <p className="text-[13px] text-gray-600">PDF, Word, Excel, CSV, texte ou image, {MAX_PROOF_FILES} fichiers à la fois, 32 Mo au plus chacun.</p>
          </div>
          <button type="button" onClick={() => input.current?.click()} disabled={busy} className={SECONDARY}>Choisir des fichiers</button>
        </div>
      ) : (
        <>
          <div>
            <h3 className="text-[14.5px] font-bold text-gray-900">{files.length > 1 ? `À quoi répondent ces ${files.length} fichiers ?` : 'À quoi répond ce fichier ?'}</h3>
            <p className="text-[13.5px] text-gray-600">Rien n&apos;est encore envoyé.</p>
          </div>
          <ul className="space-y-2">
            {files.map((f) => {
              const key = keyOf(f)
              const missing = checked && !targets[key]
              return (
                <li key={key} className="grid grid-cols-[1fr_auto] md:grid-cols-[1fr_1fr_auto] gap-2 items-center border border-gray-200 rounded-lg p-3">
                  <p className="min-w-0 text-[13.5px] font-semibold text-gray-900 break-all">{f.name} <span className="font-normal text-gray-600">{humanSize(f.size)}</span></p>
                  <select aria-label={`Demande pour ${f.name}`} aria-invalid={missing} value={targets[key] ?? ''} disabled={sending} onChange={(e) => setTargets({ ...targets, [key]: e.target.value })}
                    className={`col-span-2 md:col-span-1 row-start-2 md:row-start-auto w-full min-w-0 px-3 py-2 rounded-lg border bg-white text-[14px] ${missing ? 'border-[#A93226]' : 'border-gray-400'}`}>
                    <option value="">Choisir une demande</option>
                    {requests.map((r) => <option key={r.targetId} value={r.targetId}>{r.name}</option>)}
                    <option value={NONE}>Aucune, document utile à l&apos;audit</option>
                  </select>
                  <button type="button" aria-label={`Retirer ${f.name}`} disabled={sending} onClick={() => setFiles(files.filter((x) => x !== f))} className="p-2.5 rounded-lg text-gray-600 hover:bg-gray-100"><X size={16} aria-hidden="true" /></button>
                </li>
              )
            })}
          </ul>
          {alerts}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void submit()} disabled={sending || busy} className={PRIMARY}>{sending ? 'Envoi en cours' : files.length > 1 ? `Envoyer les ${files.length} fichiers` : 'Envoyer le fichier'}</button>
            {files.length < MAX_PROOF_FILES && <button type="button" onClick={() => input.current?.click()} disabled={sending} className={SECONDARY}>Ajouter un fichier</button>}
            <button type="button" onClick={reset} disabled={sending} className={SECONDARY}>Annuler</button>
          </div>
        </>
      )}
      {files.length === 0 && alerts}
    </section>
  )
}
