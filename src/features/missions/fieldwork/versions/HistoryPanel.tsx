import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { AssessmentValidation, AssessmentVersion } from '../../../../types/database.types'
import { ChangeList } from './ChangeList'
import type { AssessmentHistory } from './useAssessmentHistory'
import { compareVersions, findingFields, versionFields } from './versionDiff'

const at = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function titleOf(e: AssessmentValidation): string {
  if (e.stage === 'auditor_submitted') return 'Soumis'
  if (e.stage === 'client_review') return e.decision === 'rejected' ? 'Observation du client' : 'Lu par le client'
  return `${e.decision === 'rejected' ? 'Renvoyé' : 'Validé'} par ${e.stage === 'lead_review' ? 'le chef de mission' : 'l’associé'}`
}

function Content({ version }: { version: AssessmentVersion }): JSX.Element {
  const list = (rows: [string, string][]): JSX.Element[] => rows.filter(([, v]) => v).map(([label, v]) => (
    <div key={label}><dt className="font-semibold text-gray-900">{label}</dt><dd className="whitespace-pre-wrap text-gray-800 [overflow-wrap:anywhere]">{v}</dd></div>
  ))
  return (
    <div className="space-y-3">
      <dl className="space-y-2">{list(versionFields(version))}</dl>
      {version.findings.map((f, i) => (
        <section key={f.id} className="rounded-lg border border-gray-300 p-3">
          <h5 className="font-bold text-gray-900">Constat {i + 1}</h5>
          <dl className="mt-1 space-y-2">{list(findingFields(f))}</dl>
        </section>
      ))}
      {version.documents.length > 0 && <p className="text-gray-800 [overflow-wrap:anywhere]"><strong className="font-semibold">Documents :</strong> {version.documents.join(', ')}</p>}
    </div>
  )
}

function VersionRow({ version, previous, author }: { version: AssessmentVersion; previous?: AssessmentVersion; author: string }): JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <li className="py-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between gap-2 text-left">
        <span><span className="font-semibold text-gray-900">Version {version.version}</span><span className="block text-gray-700">{at(version.submitted_at)}, {author}</span></span>
        <ChevronDown size={15} aria-hidden="true" className={`shrink-0 text-gray-600 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-4 pb-3">
          <Content version={version} />
          {previous && <div className="space-y-2 border-t border-gray-200 pt-3"><h5 className="font-bold text-gray-900">Changements depuis la version {previous.version}</h5><ChangeList changes={compareVersions(previous, version)} /></div>}
        </div>
      )}
    </li>
  )
}

/** Décisions prises sur le contrôle, puis chaque version soumise, telle qu'elle était. */
export function HistoryPanel({ history }: { history: AssessmentHistory }): JSX.Element {
  const { events, versions, nameOf, loading, failed } = history
  if (loading) return <p className="text-[13px] text-gray-700">Chargement...</p>
  if (failed) return <p role="alert" className="text-[13px] text-red-700">L&rsquo;historique ne se charge pas. Rechargez la page.</p>
  return (
    <div className="space-y-4 text-[13px]">
      <ol className="space-y-3">
        {[...events].reverse().map((e) => (
          <li key={e.id} className={`border-l-2 pl-3 ${e.decision === 'rejected' ? 'border-red-700' : 'border-forest-700'}`}>
            <p className="font-semibold text-gray-900">{titleOf(e)}</p>
            <p className="text-gray-700">{e.stage === 'client_review' ? '' : `${nameOf(e.validated_by)}, `}{at(e.created_at)}</p>
            {e.comment && <p className="mt-1 whitespace-pre-wrap text-gray-900 [overflow-wrap:anywhere]">{e.comment}</p>}
          </li>
        ))}
      </ol>
      {versions.length > 0 && (
        <section>
          <h4 className="font-bold text-gray-900">Versions soumises</h4>
          <p className="text-gray-700">Conservées telles quelles. Seule l&rsquo;équipe d&rsquo;audit les voit.</p>
          <ul className="mt-2 divide-y divide-gray-200">
            {[...versions].reverse().map((v) => <VersionRow key={v.id} version={v} previous={versions.find((p) => p.version === v.version - 1)} author={nameOf(v.submitted_by)} />)}
          </ul>
        </section>
      )}
    </div>
  )
}
