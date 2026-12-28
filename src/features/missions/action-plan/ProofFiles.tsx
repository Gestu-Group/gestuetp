import { useState } from 'react'
import { Paperclip } from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import { useToast } from '../../../hooks/useToast'
import { humanSize } from '../uploadValidation'
import type { CorrectiveActionProof } from '../../../types/database.types'

const LINK_SECONDS = 120

/** Fichiers d'une preuve. Le lien est créé au clic et ne dure que deux minutes. */
export function ProofFiles({ files }: { files: CorrectiveActionProof[] }): JSX.Element | null {
  const toast = useToast()
  const [opening, setOpening] = useState<string | null>(null)
  if (files.length === 0) return null

  const download = async (file: CorrectiveActionProof): Promise<void> => {
    setOpening(file.id)
    const { data, error } = await supabase.storage.from('action-proofs').createSignedUrl(file.file_path, LINK_SECONDS, { download: file.file_name })
    setOpening(null)
    if (error) {
      console.error('ProofFiles:', error.message)
      toast.error('Le fichier ne s\'ouvre pas. Réessayez dans un instant.')
      return
    }
    window.location.assign(data.signedUrl)
  }

  return (
    <ul className="space-y-1.5 mt-2">
      {files.map((f) => (
        <li key={f.id}>
          <button type="button" onClick={() => void download(f)} disabled={opening === f.id} aria-label={`Télécharger ${f.file_name}`}
            className="w-full flex items-start gap-2 text-left rounded-lg border border-gray-300 bg-white px-3 py-2 text-[13px] hover:border-forest-700 disabled:opacity-60">
            <Paperclip size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-forest-700" />
            <span className="min-w-0 flex-1 break-words font-semibold text-forest-700">{f.file_name}</span>
            <span className="shrink-0 text-gray-600">{humanSize(f.file_size)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
