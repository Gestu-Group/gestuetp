import { useState } from 'react'
import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { useToast } from '../../../../hooks/useToast'
import type { NoteAgreement } from '../../../reports/scoping-note/noteContent'
import { CARD, CARD_TITLE, TEXT_LINK } from '../../frame/frameStyles'
import { longDate } from '../../frame/missionDates'
import { ROW_BUTTON, TAG } from '../formStyles'
import type { SharedNote } from '../useScopingData'
import { moment, noteStatus, type NoteAudience } from './noteState'
import { PdfLink } from './PdfLink'
import type { NoteSharing } from './useNoteSharing'

interface SharedNoteCardProps {
  notes: SharedNote[]
  audience: NoteAudience
  /** Le cadrage a changé depuis le partage. */
  outdated: boolean
  nameOf: (userId: string | null) => string
  sharing: NoteSharing
  /** Absent quand la mission est clôturée. */
  onNewVersion?: () => void
}

function situation(note: SharedNote, name: string, audience: NoteAudience): { title: string; text: string } {
  if (note.response === 'agreed') return { title: `${name} a donné son accord.`, text: `Le ${moment(note.responded_at ?? note.shared_at)}.${note.response_text ? ` « ${note.response_text} »` : ''}` }
  if (note.response === 'correction') return { title: `${name} signale un point à corriger.`, text: `« ${note.response_text} »` }
  if (note.approval_requested) return { title: `${name} n’a pas encore répondu.`, text: note.read_at ? 'La note a été lue. Vous pouvez terminer le cadrage sans attendre son accord.' : 'Vous pouvez terminer le cadrage sans attendre son accord.' }
  if (audience === 'internal') return { title: 'Version enregistrée.', text: 'Elle est conservée avec la mission.' }
  return note.read_at ? { title: 'La note a été consultée.', text: `Première lecture le ${moment(note.read_at)}.` } : { title: 'La note n’a pas encore été consultée.', text: 'Aucun accord n’est demandé.' }
}

export function SharedNoteCard({ notes, audience, outdated, nameOf, sharing, onNewVersion }: SharedNoteCardProps): JSX.Element {
  const toast = useToast()
  const [reminded, setReminded] = useState(false)
  const last = notes[0]
  const verb = audience === 'internal' ? 'enregistrée' : 'partagée'
  const agreementOf = (n: SharedNote): NoteAgreement => ({ ...n, responder: n.responded_by ? nameOf(n.responded_by) : null })
  const status = noteStatus(last, true, audience)
  const now = situation(last, nameOf(last.responded_by ?? last.requested_from), audience)

  const remind = async (): Promise<void> => {
    const refusal = await sharing.remind()
    if (refusal) { toast.error(refusal); return }
    setReminded(true)
    toast.success('Rappel envoyé')
  }

  return (
    <>
      <section className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={CARD_TITLE}>Version {last.version} {verb} le {longDate(last.shared_at, false)}</h2>
          <span className={`${TAG} ${status.tone}`}>{status.label}</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-gray-100 p-3 text-[13px]">
          <p className="min-w-0 flex-1 basis-60 text-gray-700 [overflow-wrap:anywhere]"><strong className="block font-semibold text-gray-900">{now.title}</strong>{now.text}</p>
          {last.approval_requested && !last.response && onNewVersion && <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON}`} disabled={sharing.busy || reminded} onClick={() => void remind()}>{reminded ? 'Rappel envoyé' : 'Relancer'}</button>}
        </div>
        {outdated && onNewVersion && <p className="mt-3 text-[13px] font-medium text-gray-900">Le cadrage a changé depuis cette version. Partagez-en une nouvelle si ces changements concernent {audience === 'internal' ? 'la mission' : 'l’organisation auditée'}.</p>}
        <div className="mt-2 flex flex-wrap gap-x-6">
          <PdfLink label={`Voir la version ${last.version}`} load={() => Promise.resolve({ content: last.content, agreement: agreementOf(last) })} />
          {onNewVersion && <button type="button" className={`${TEXT_LINK} min-h-10`} onClick={onNewVersion}>Préparer une nouvelle version</button>}
        </div>
      </section>
      {notes.length > 1 && (
        <section className={CARD}>
          <h2 className={CARD_TITLE}>Versions précédentes</h2>
          <ul className="mt-1 divide-y divide-gray-200">
            {notes.slice(1).map((n) => {
              const s = noteStatus(n, false, audience)
              return (
                <li key={n.id} className="flex flex-wrap items-center gap-3 py-3 text-[13px]">
                  <div className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere]">
                    <p className="font-semibold text-gray-900">Version {n.version} <span className={`${TAG} ml-1 ${s.tone}`}>{s.label}</span></p>
                    <p className="text-gray-600">{verb === 'partagée' ? 'Partagée' : 'Enregistrée'}{n.sharer ? ` par ${n.sharer.first_name} ${n.sharer.last_name}` : ''} le {moment(n.shared_at)}.{n.change_note ? ` ${n.change_note}` : ''}</p>
                    {n.response_text && <p className="text-gray-800">{nameOf(n.responded_by)} : « {n.response_text} »</p>}
                  </div>
                  <PdfLink label={`Voir la version ${n.version}`} load={() => Promise.resolve({ content: n.content, agreement: agreementOf(n) })} />
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <p className="rounded-xl border border-gray-300 bg-white p-4 text-[13px] text-gray-700"><strong className="block font-semibold text-gray-900">Une version {verb} ne change plus</strong>Si vous modifiez le cadrage, {audience === 'internal' ? 'enregistrez' : 'partagez'} une nouvelle version.</p>
    </>
  )
}
