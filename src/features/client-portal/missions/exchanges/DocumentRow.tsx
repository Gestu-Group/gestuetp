import { useId, useRef, useState } from 'react'
import { dayLabel, isPast } from '../../../missions/evidenceStatus'
import { addProofFiles, PROOF_ACCEPT } from '../plan/actionProof'
import { PRIMARY, SECONDARY } from './exchangeSections'
import { plural } from '../results/clientResults'
import type { FileRow, RequestedDocument } from './requestedDocuments'

interface Props {
  doc: RequestedDocument
  canContribute: boolean
  /** Fichiers du dossier qui ne répondent pas encore à cette demande. */
  reusable: FileRow[]
  sending: boolean
  busy: boolean
  onSend: (files: File[]) => Promise<string | null>
  onLink: (documentId: string) => Promise<string | null>
  onDecline: () => void
}

/** Un document à fournir, ou déjà transmis. */
export function DocumentRow({ doc, canContribute, reusable, sending, busy, onSend, onLink, onDecline }: Props): JSX.Element {
  const input = useRef<HTMLInputElement>(null)
  const linkId = useId()
  const [problem, setProblem] = useState<string | null>(null)
  const [linking, setLinking] = useState(false)
  const [chosen, setChosen] = useState('')
  const sent = doc.awaitedIds.length === 0
  const late = isPast(doc.dueDate)
  const file = doc.files[0]

  const choose = async (list: FileList | null): Promise<void> => {
    const { files, refusals } = addProofFiles([], Array.from(list ?? []))
    if (input.current) input.current.value = ''
    // Tout ou rien : un fichier écarté en silence passerait pour envoyé.
    if (refusals.length > 0) { setProblem(refusals.join(' ')); return }
    if (files.length > 0) setProblem(await onSend(files))
  }
  const link = async (): Promise<void> => {
    const failure = await onLink(chosen)
    setProblem(failure)
    if (!failure) { setLinking(false); setChosen('') }
  }

  return (
    <li className="px-4 py-4 flex flex-col lg:flex-row lg:items-start gap-3">
      <div className="flex-1 min-w-0 space-y-1">
        <p className="text-[14.5px] font-semibold text-gray-900 break-words">{doc.name}</p>
        {!sent && doc.description && <p className="text-[13.5px] text-gray-600 break-words">{doc.description}</p>}
        {!sent && <p className="text-[13px] text-gray-600">Sert à vérifier {plural(doc.controls, 'point de contrôle', 'points de contrôle')}</p>}
        {!sent && doc.dueDate && (
          <p className={`text-[13px] ${late ? 'font-semibold text-[#A93226]' : 'text-gray-600'}`}>{late ? 'En retard, à envoyer avant le ' : 'À envoyer avant le '}{dayLabel(doc.dueDate)}</p>
        )}
        {doc.status === 'reissued' && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13.5px] text-amber-900">
            <p className="font-semibold">Demandé à nouveau par l&apos;équipe d&apos;audit</p>
            {doc.auditorResponse && <p className="whitespace-pre-wrap break-words">{doc.auditorResponse}</p>}
          </div>
        )}
        {file && (
          <p className="text-[13px] text-gray-600">
            {sent ? '' : 'Dernier envoi : '}<span className="break-all">{file.file_name}</span>, déposé le {dayLabel(file.created_at)}{doc.files.length > 1 ? ` (${doc.files.length} fichiers en tout)` : ''}
          </p>
        )}
        {problem && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13.5px] text-[#A93226] break-words">
            <p className="font-semibold">Rien n&apos;a été envoyé</p><p>{problem}</p>
          </div>
        )}
        {linking && (
          <div className="pt-1">
            <label htmlFor={linkId} className="block text-[13px] font-semibold text-gray-900 mb-1">Fichier déjà au dossier</label>
            <select id={linkId} value={chosen} disabled={busy} onChange={(e) => setChosen(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-400 bg-white text-[14px]">
              <option value="">Choisir un fichier</option>
              {reusable.map((f) => <option key={f.id} value={f.id}>{f.file_name}, {dayLabel(f.created_at)}</option>)}
            </select>
            <button type="button" onClick={() => void link()} disabled={busy || !chosen} className={`${PRIMARY} mt-2`}>Transmettre ce fichier</button>
          </div>
        )}
      </div>
      {canContribute && (
        <div className="flex flex-wrap gap-2 lg:justify-end shrink-0">
          <input ref={input} type="file" multiple hidden accept={PROOF_ACCEPT} aria-label={`Fichiers pour ${doc.name}`} onChange={(e) => void choose(e.target.files)} />
          {!sent && doc.awaitedIds.length > 0 && <button type="button" onClick={onDecline} disabled={busy} className={SECONDARY}>Je ne l&apos;ai pas</button>}
          {!sent && reusable.length > 0 && <button type="button" onClick={() => setLinking(!linking)} aria-expanded={linking} disabled={busy} className={SECONDARY}>Déjà déposé</button>}
          <button type="button" onClick={() => input.current?.click()} disabled={busy} className={sent ? SECONDARY : PRIMARY}>
            {sending ? 'Envoi en cours' : problem ? 'Choisir un autre fichier' : sent ? 'Ajouter une version' : 'Déposer'}
            <span className="sr-only"> : {doc.name}</span>
          </button>
        </div>
      )}
    </li>
  )
}
