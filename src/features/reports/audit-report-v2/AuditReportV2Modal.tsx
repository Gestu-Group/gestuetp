import { useEffect, useState } from 'react'
import { Download, ExternalLink, X } from 'lucide-react'
import { ErrorAlert } from '../../../components/ui/ErrorAlert'
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../components/ui/buttonStyles'
import type { AuditReportData } from '../generateAuditReportPDF'
import { reportFailure } from '../reportFailure'
import { buildAuditReport } from './renderAuditReportV2'

/**
 * Aperçu du vrai PDF, avant diffusion. Export par défaut : chargé à la demande, pour garder
 * react-pdf hors du chargement initial. Le même fichier sert à l'aperçu, à l'onglet et au
 * téléchargement : si le navigateur n'affiche pas les PDF dans la page, les deux autres marchent.
 */
export default function AuditReportV2Modal({ data, onClose }: { data: AuditReportData; onClose: () => void }): JSX.Element {
  const [file, setFile] = useState<{ url: string; name: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    let url: string | null = null
    buildAuditReport(data)
      .then(({ blob, name }) => {
        if (!active) return
        url = URL.createObjectURL(blob)
        setFile({ url, name })
      })
      .catch((err: unknown) => { if (active) setError(reportFailure('build', err).message) })
    return () => { active = false; if (url) URL.revokeObjectURL(url) }
  }, [data])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/60 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Aperçu du rapport d’audit" className="mx-auto flex w-full max-w-5xl flex-1 flex-col overflow-hidden rounded-xl bg-white" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-5 py-3">
          <h3 className="font-semibold text-gray-900">Aperçu du rapport d&rsquo;audit</h3>
          <div className="flex flex-wrap items-center gap-2">
            {file && (
              <>
                <a href={file.url} target="_blank" rel="noreferrer" className={`${SECONDARY_BUTTON} gap-1.5`}><ExternalLink size={15} aria-hidden="true" /> Ouvrir dans un onglet</a>
                <a href={file.url} download={file.name} className={`${PRIMARY_BUTTON} gap-1.5`}><Download size={15} aria-hidden="true" /> Télécharger</a>
              </>
            )}
            <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-lg text-gray-600 hover:bg-gray-100" aria-label="Fermer"><X size={18} /></button>
          </div>
        </div>
        <div className="min-h-0 flex-1 bg-gray-100">
          {error ? <div className="p-5"><ErrorAlert message={error} /></div>
            : file ? <iframe src={file.url} title="Aperçu du rapport d’audit" className="h-full w-full border-0" />
              : <LoadingSpinner />}
        </div>
      </div>
    </div>
  )
}
