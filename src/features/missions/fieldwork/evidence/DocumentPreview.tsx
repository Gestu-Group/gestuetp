import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { supabase } from '../../../../lib/supabase'
import type { Document } from '../../../../types/database.types'
import { TEXT_LINK } from '../../frame/frameStyles'

const LINK_SECONDS = 300

/** Document ouvert à côté du contrôle, à la place de la colonne de droite. */
export function DocumentPreview({ doc, onClose }: { doc: Document; onClose: () => void }): JSX.Element {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let left = false
    title.current?.focus()
    void supabase.storage.from('documents').createSignedUrl(doc.file_path, LINK_SECONDS).then(({ data, error }) => {
      if (left) return
      if (error) console.error('DocumentPreview:', error.message)
      setUrl(data?.signedUrl ?? null)
      setFailed(error !== null)
    })
    return () => { left = true }
  }, [doc.file_path])

  const mime = doc.mime_type ?? ''
  return (
    <section aria-label="Aperçu du document" className="flex h-[70vh] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex items-start gap-2 border-b border-gray-200 p-3">
        <h3 ref={title} tabIndex={-1} className="min-w-0 flex-1 text-sm font-bold text-gray-900 outline-none [overflow-wrap:anywhere]">{doc.file_name}</h3>
        <button type="button" onClick={onClose} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-gray-300 px-3 text-[13px] font-medium text-gray-800 hover:bg-gray-50"><X size={14} aria-hidden="true" /> Fermer</button>
      </div>
      <div className="min-h-0 flex-1 bg-gray-100">
        {failed && <p role="alert" className="p-4 text-[13px] text-red-700">Ce document ne s’ouvre pas. Réessayez dans un instant.</p>}
        {!url && !failed && <p className="p-4 text-[13px] text-gray-700">Chargement...</p>}
        {url && mime.includes('pdf') && <iframe src={url} title={doc.file_name} className="h-full w-full border-0 bg-white" />}
        {url && mime.startsWith('image/') && <img src={url} alt={doc.file_name} className="mx-auto max-h-full max-w-full object-contain" />}
        {url && !mime.includes('pdf') && !mime.startsWith('image/') && <p className="p-4 text-[13px] text-gray-800">Ce type de fichier ne s’affiche pas ici. Ouvrez-le dans un nouvel onglet.</p>}
      </div>
      {url && <p className="border-t border-gray-200 px-3 py-2"><a href={url} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>Ouvrir dans un nouvel onglet</a></p>}
    </section>
  )
}
