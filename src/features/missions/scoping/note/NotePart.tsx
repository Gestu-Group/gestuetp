import { useState } from 'react'
import { useToast } from '../../../../hooks/useToast'
import type { MissionScope } from '../../../../types/database.types'
import { contentChanged } from '../../../reports/scoping-note/noteContent'
import type { ScopingTab } from '../../missionTab'
import type { MissionDetail } from '../../useMissionDetail'
import type { SharedNote } from '../useScopingData'
import { noteTexts, type NoteAudience, type NoteTexts } from './noteState'
import { NoteShareForm } from './NoteShareForm'
import { NoteSummary } from './NoteSummary'
import { SharedNoteCard } from './SharedNoteCard'
import { useNoteSharing } from './useNoteSharing'

interface NotePartProps {
  mission: MissionDetail
  audience: NoteAudience
  scope: MissionScope | null
  notes: SharedNote[]
  controls: number
  excluded: number
  people: { team: number; contacts: number }
  onGo: (tab: ScopingTab) => void
  onEditDate?: () => void
  onInvite: () => void
  /** Change quand les accès du client ont pu changer. */
  accessToken: number
  /** Textes en cours de relecture, gardés en changeant de partie. */
  draft: NoteTexts | null
  onDraft: (texts: NoteTexts | null) => void
  onShared: () => void
}

/** Partie « Note de cadrage » : relecture, partage, puis suivi de la réponse. */
export function NotePart({ mission, audience, scope, notes, controls, excluded, people, onGo, onEditDate, onInvite, accessToken, draft, onDraft, onShared }: NotePartProps): JSX.Element {
  const toast = useToast()
  const sharing = useNoteSharing(mission.id, `${mission.end_date} ${scope?.updated_at} ${people.contacts} ${controls}`, accessToken, onShared)
  const [writing, setWriting] = useState(draft !== null)
  const texts = draft ?? noteTexts(scope)
  const last = notes[0]
  const closed = mission.status === 'closure'
  const nameOf = (id: string | null): string => sharing.approvers?.find((a) => a.userId === id)?.name ?? 'Le client'

  if (last && !writing) {
    const outdated = sharing.current !== null && contentChanged(last.content, sharing.current)
    return <div className="space-y-4"><SharedNoteCard notes={notes} audience={audience} outdated={outdated} nameOf={nameOf} sharing={sharing} onNewVersion={closed ? undefined : () => setWriting(true)} /></div>
  }
  if (closed) return <p className="rounded-xl border border-gray-300 bg-white p-5 text-[13px] text-gray-800">Aucune note de cadrage n&rsquo;a été partagée pour cette mission.</p>
  return (
    <div className="space-y-4">
      <NoteSummary missionId={mission.id} scope={scope} controls={controls} excluded={excluded} people={people} followUp={sharing.current && (sharing.current.follow_up ?? true)} followUpFixed={audience === 'information'} dates={{ start: mission.start_date, end: mission.end_date }} texts={texts} exclusions={sharing.current?.exclusions ?? []} onGo={onGo} onEditDate={onEditDate} />
      <NoteShareForm audience={audience} version={(last?.version ?? 0) + 1} hasObjectives={Boolean(scope?.objectives)} texts={texts} onTexts={(patch) => onDraft({ ...texts, ...patch })} sharing={sharing}
        onWriteObjectives={() => onGo('mission')} onInvite={onInvite} onCancel={last ? () => { onDraft(null); setWriting(false) } : undefined}
        onDone={(informed) => {
          onDraft(null)
          setWriting(false)
          if (audience !== 'internal' && informed === 0) toast.info('Note partagée, mais personne n’est prévenu', { description: 'Aucun contact n’a accès à cette mission. Invitez une personne au portail.' })
          else toast.success(audience === 'internal' ? 'Note enregistrée' : 'Note partagée')
        }} />
    </div>
  )
}
