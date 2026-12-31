import { useState } from 'react'
import { Paperclip } from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import { useToast } from '../../../hooks/useToast'
import { TEXT_LINK } from '../frame/frameStyles'

interface PrivateFileLinkProps {
  bucket: 'observation-files' | 'documents'
  path: string
  name: string
}

/** Fichier privé : le lien est créé au clic et ne dure que deux minutes. */
export function PrivateFileLink({ bucket, path, name }: PrivateFileLinkProps): JSX.Element {
  const toast = useToast()
  const [opening, setOpening] = useState(false)
  const download = async (): Promise<void> => {
    setOpening(true)
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 120, { download: name })
    setOpening(false)
    if (error) {
      toast.error('Le fichier ne s’ouvre pas. Réessayez dans un instant.', error)
      return
    }
    window.location.assign(data.signedUrl)
  }
  return (
    <button type="button" onClick={() => void download()} disabled={opening} aria-label={`Télécharger ${name}`} className={`${TEXT_LINK} max-w-full gap-1.5 text-left`}>
      <Paperclip size={14} aria-hidden="true" className="shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
    </button>
  )
}
