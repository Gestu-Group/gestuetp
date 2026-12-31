import { Link, useParams } from 'react-router-dom'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { LoadingSpinner } from '../../../../components/ui/LoadingSpinner'
import type { MissionScopingNote } from '../../../../types/database.types'
import { longDate } from '../../../missions/frame/missionDates'
import { PdfLink } from '../../../missions/scoping/note/PdfLink'
import { noteRows } from '../../../reports/scoping-note/noteContent'
import { CARD } from '../../home/HomeSection'
import { useClientMissionDetail } from '../useClientMissionDetail'
import { NoteResponseForm } from './NoteResponseForm'
import { useClientNote } from './useClientNote'

function GivenAnswer({ note }: { note: MissionScopingNote }): JSX.Element {
  return (
    <>
      <h2 className="text-base font-semibold text-gray-900">{note.response === 'agreed' ? 'Votre organisation a donné son accord' : 'Votre organisation a signalé un point à corriger'}</h2>
      {note.response_text && <p className="mt-2 whitespace-pre-line text-[13px] text-gray-900 [overflow-wrap:anywhere]">« {note.response_text} »</p>}
      <p className="mt-2 text-[13px] text-gray-700">Réponse envoyée le {longDate(note.responded_at ?? note.shared_at)}.{note.response === 'correction' ? ' Vous serez prévenu si une nouvelle version est partagée.' : ''}</p>
    </>
  )
}

/** Note de cadrage côté client : ce qui est prévu, et l'accord facultatif d'un approbateur. */
export function ClientNotePage(): JSX.Element {
  const { id } = useParams<{ id: string }>()
  const { mission, permission, loading: missionLoading, error } = useClientMissionDetail(id)
  const { note, loading, failed, sending, sendError, respond } = useClientNote(id)

  if (missionLoading || loading) return <LoadingSpinner />
  if (error || !mission) return <ErrorAlert message={error ?? 'Mission introuvable.'} />
  if (failed) return <ErrorAlert message="La note de cadrage ne se charge pas. Réessayez dans un instant." />
  const asked = Boolean(note?.approval_requested)
  const canAnswer = asked && !note?.response && permission === 'approver' && mission.status !== 'closure'

  return (
    <div className="space-y-5">
      <div>
        <Link to={`/client/missions/${mission.id}`} className="inline-flex min-h-6 items-center text-[13px] font-semibold text-forest-700 underline underline-offset-2 [overflow-wrap:anywhere]">{mission.name}</Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-gray-900">Note de cadrage</h1>
        {note && <p className="mt-1 text-[14px] text-gray-600">Version {note.version}, partagée le {longDate(note.shared_at)}</p>}
      </div>
      {!note ? <p className={`${CARD} p-5 text-[13px] text-gray-800`}>Aucune note de cadrage n&rsquo;a été partagée pour cette mission.</p> : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
          <section className={`${CARD} p-5`}>
            <h2 className="text-base font-semibold text-gray-900">Ce qui est prévu</h2>
            {note.change_note && <p className="mt-2 rounded-lg bg-gray-100 p-3 text-[13px] text-gray-900 [overflow-wrap:anywhere]"><strong className="font-semibold">Ce qui a changé :</strong> {note.change_note}</p>}
            <dl className="mt-2 divide-y divide-gray-200">
              {noteRows(note.content).map((r) => (
                <div key={r.label} className="grid gap-1 py-3 text-[13px] sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4">
                  <dt className="font-semibold text-gray-900">{r.label}</dt>
                  <dd className="min-w-0 space-y-1 text-gray-800 [overflow-wrap:anywhere]">{r.lines.map((l, i) => <p key={i}>{l}</p>)}</dd>
                </div>
              ))}
            </dl>
            <PdfLink label="Télécharger la note complète" load={() => Promise.resolve({ content: note.content, agreement: { ...note, responder: null } })} />
          </section>
          <div className="min-w-0 space-y-5">
            {(canAnswer || note.response) && <section className={`${CARD} p-5`}>{canAnswer ? <NoteResponseForm sending={sending} error={sendError} onSend={respond} /> : <GivenAnswer note={note} />}</section>}
            <section className={`${CARD} p-5`}>
              <h2 className="text-base font-semibold text-gray-900">Ce qu&rsquo;il faut savoir</h2>
              <ul className="mt-2 list-disc space-y-2 pl-5 text-[13px] text-gray-800">
                {asked ? (
                  <>
                    <li>L&rsquo;accord porte sur les conditions de l&rsquo;audit, pas sur ses résultats.</li>
                    <li>L&rsquo;audit peut commencer avant votre réponse.</li>
                    <li>Seul un approbateur peut donner son accord. Les autres contacts peuvent lire la note.</li>
                  </>
                ) : <li>Cette note vous est remise pour information. Aucune réponse n&rsquo;est attendue.</li>}
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}
