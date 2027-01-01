import { useState } from 'react'
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog'
import { ErrorAlert } from '../../../../components/ui/ErrorAlert'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import type { ClientContact } from '../../../../types/database.types'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import type { ControlInfo } from '../../scoping/controls/controlIndex'
import { ROW_BUTTON } from '../../scoping/formStyles'
import type { MissionDetail, MissionMemberRow } from '../../useMissionDetail'
import type { PriorityControl } from '../programme/planningModel'
import type { PlannedInterview } from '../usePlanningData'
import { InterviewDialog } from './InterviewDialog'
import { InterviewNotesDialog } from './InterviewNotesDialog'
import { InterviewRow } from './InterviewRow'
import { useInterviews } from './useInterviews'
import { useRescheduleRequests } from './useRescheduleRequests'

interface InterviewsPartProps {
  mission: MissionDetail
  interviews: PlannedInterview[]
  contacts: ClientContact[]
  members: MissionMemberRow[]
  names: Map<string, string>
  index: Map<string, ControlInfo>
  priority: PriorityControl[]
  canEdit: boolean
  showClient: boolean
  onChange: () => void
}

const FIRST = 5

export function InterviewsPart({ mission, interviews, contacts, members, names, index, priority, canEdit, showClient, onChange }: InterviewsPartProps): JSX.Element {
  const api = useInterviews(mission.id, onChange)
  const { requests, error, keep } = useRescheduleRequests(mission.id, interviews)
  const [open, setOpen] = useState<{ interview: PlannedInterview | null; controls: string[] } | null>(null)
  const [reading, setReading] = useState<PlannedInterview | null>(null)
  const [asking, setAsking] = useState<{ what: 'cancel' | 'delete'; interview: PlannedInterview } | null>(null)
  const covered = new Set(interviews.filter((i) => i.status !== 'cancelled').flatMap((i) => i.control_ids))
  const uncovered = priority.filter((c) => !covered.has(c.id))
  const confirm = async (): Promise<void> => {
    if (!asking) return
    if (asking.what === 'cancel') await api.setStatus(asking.interview.id, 'cancelled')
    else await api.remove(asking.interview.id)
    setAsking(null)
  }

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className={CARD}>
        <h2 className={CARD_TITLE}>{showClient ? 'Entretiens avec le client' : 'Entretiens'}</h2>
        {error && <ErrorAlert message="Les demandes d’un autre horaire ne se chargent pas. Rechargez la page." />}
        {interviews.length === 0 && <p className="mt-2 text-[13px] text-gray-700">Aucun entretien prévu pour le moment.</p>}
        <ul className="divide-y divide-gray-200">
          {interviews.map((i) => (
            <InterviewRow key={i.id} interview={i} auditor={names.get(i.auditor_id)} covered={i.control_ids.filter((c) => index.has(c)).length} request={requests.get(i.id)} canEdit={canEdit} busy={api.saving}
              people={i.actor_ids.map((a) => contacts.find((c) => c.id === a)?.name).filter(Boolean).join(', ')} onEdit={() => setOpen({ interview: i, controls: [] })} onRead={() => setReading(i)}
              onStatus={(s) => void api.setStatus(i.id, s)} onAsk={(what) => setAsking({ what, interview: i })} onKeep={() => keep(i.id)} />
          ))}
        </ul>
        {canEdit && <button type="button" className={`${PRIMARY_BUTTON} mt-3 min-h-11`} onClick={() => setOpen({ interview: null, controls: [] })}>Prévoir un entretien</button>}
      </section>
      <div className="space-y-5">
        {uncovered.length > 0 && (
          <section className={CARD}>
            <h2 className={CARD_TITLE}>Contrôles prioritaires sans entretien</h2>
            <p className="text-[13px] text-gray-600">Facultatif. Un document peut suffire.</p>
            <ul className="mt-2 divide-y divide-gray-200">
              {uncovered.slice(0, FIRST).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 py-3 text-[13px]">
                  <span className="min-w-0 flex-1 basis-32"><span className="block font-medium text-gray-900">{c.name}</span><span className="block text-gray-600">{c.code}, risque {c.level.label.toLowerCase()}</span></span>
                  {canEdit && <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON}`} aria-label={`Prévoir un entretien pour ${c.name}`} onClick={() => setOpen({ interview: null, controls: [c.id] })}>Prévoir</button>}
                </li>
              ))}
            </ul>
            {uncovered.length > FIRST && <p className="text-[13px] text-gray-700">Et {uncovered.length - FIRST} autres.</p>}
          </section>
        )}
        {showClient && <section className={CARD}><h2 className={CARD_TITLE}>Le client est prévenu</h2><p className="mt-2 text-[13px] text-gray-700">Il reçoit un message quand un entretien est prévu, déplacé ou annulé. Il ne voit pas vos notes.</p></section>}
      </div>
      {open && <InterviewDialog mission={mission} interview={open.interview} initialControls={open.controls} controls={[...index.values()]} uncovered={uncovered} members={members} contacts={contacts} api={api} showClient={showClient} onClose={() => setOpen(null)} />}
      {reading && <InterviewNotesDialog interview={reading} contact={contacts.find((c) => reading.actor_ids.includes(c.id))} auditorName={names.get(reading.auditor_id) ?? 'Auditeur'} missionName={mission.name}
        controlCodes={reading.control_ids.flatMap((id) => index.get(id)?.code ?? [])} onClose={() => setReading(null)} />}
      {asking && <ConfirmDialog open variant="danger" busy={api.saving} title={asking.what === 'cancel' ? 'Annuler cet entretien ?' : 'Supprimer cet entretien ?'}
        message={asking.what === 'cancel' ? `« ${asking.interview.title} » sera annulé.${showClient ? ' Le client sera prévenu.' : ''}` : `« ${asking.interview.title} » et ses notes seront effacés définitivement.`}
        confirmLabel={asking.what === 'cancel' ? 'Annuler l’entretien' : 'Supprimer'} cancelLabel="Fermer" onConfirm={() => void confirm()} onClose={() => setAsking(null)} />}
    </div>
  )
}
