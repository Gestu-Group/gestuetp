import { useState, type ReactNode } from 'react'
import { useToast } from '../../../../hooks/useToast'
import { dayLabel } from '../../../missions/evidenceStatus'
import { interviewWhen, isAhead, upcomingInterviews, type ClientInterview } from '../interviews'
import { ExchangeEmpty, ExchangeProblem } from './ExchangeProblem'
import { SECONDARY } from './exchangeSections'
import { downloadInterview } from './interviewCalendar'
import { RescheduleDialog } from './RescheduleDialog'
import type { ClientInterviewsApi } from './useClientInterviews'

const STATUS: Record<ClientInterview['status'], { label: string; badge: string }> = {
  scheduled: { label: 'Passé', badge: 'text-gray-700 bg-gray-100' },
  rescheduled: { label: 'Reporté, nouvelle date à venir', badge: 'text-amber-900 bg-amber-100' },
  cancelled: { label: 'Annulé', badge: 'text-[#A93226] bg-red-50' },
  completed: { label: 'Terminé', badge: 'text-gray-700 bg-gray-100' },
}

function DayTile({ day }: { day: string }): JSX.Element {
  const [y, m, d] = day.split('-').map(Number)
  return (
    <div aria-hidden="true" className="w-14 h-14 shrink-0 rounded-lg bg-forest-50 text-forest-900 flex flex-col items-center justify-center">
      <span className="text-[18px] font-bold leading-none">{d}</span>
      <span className="text-[12px]">{new Date(y, m - 1, d).toLocaleDateString('fr-FR', { month: 'short' })}</span>
    </div>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      <h3 className="px-4 py-3 border-b border-gray-200 text-[15px] font-bold text-gray-900">{title}</h3>
      <ul className="divide-y divide-gray-200">{children}</ul>
    </section>
  )
}

export function ClientInterviewsPanel({ data, canContribute }: { data: ClientInterviewsApi; canContribute: boolean }): JSX.Element {
  const { interviews, loading, error, refetch } = data
  const toast = useToast()
  const [moving, setMoving] = useState<ClientInterview | null>(null)

  if (error) return <ExchangeProblem title="Vos entretiens ne se chargent pas" text="Un entretien est peut-être prévu prochainement." onRetry={refetch} />
  if (loading && interviews.length === 0) return <p role="status" className="p-8 text-center text-[13.5px] text-gray-600">Chargement des entretiens</p>
  if (interviews.length === 0) return <ExchangeEmpty title="Aucun entretien prévu pour le moment" text="Vous serez prévenu dès qu'un entretien sera fixé." />

  const planned = upcomingInterviews(interviews)
  const ahead = interviews.filter(isAhead)
  const others = interviews.filter((i) => !isAhead(i)).reverse()

  const item = (i: ClientInterview): JSX.Element => {
    const coming = planned.includes(i)
    return (
      <li key={i.id} className="px-4 py-4 flex flex-col lg:flex-row lg:items-start gap-3">
        <div className="flex gap-3 flex-1 min-w-0">
          <DayTile day={i.scheduled_date} />
          <div className="min-w-0 space-y-0.5 text-[13.5px] text-gray-600 break-words">
            <p className="text-[14.5px] font-semibold text-gray-900">{i.title}</p>
            <p>{i.status === 'rescheduled' && 'Était prévu '}{interviewWhen(i)}{i.auditor_name && `, avec ${i.auditor_name}`}</p>
            {i.location && <p>Lieu : {i.location}</p>}
            {i.topics.length > 0 && <p>Sujets : {i.topics.join(', ')}</p>}
            {!coming && <p><span className={`inline-block text-[12.5px] font-semibold px-2 py-0.5 rounded-full ${STATUS[i.status].badge}`}>{STATUS[i.status].label}</span></p>}
            {coming && i.reschedule_requested_at && <p className="font-semibold text-amber-900">Autre horaire demandé le {dayLabel(i.reschedule_requested_at)}. L&apos;équipe d&apos;audit va vous répondre.</p>}
          </div>
        </div>
        {coming && (
          <div className="flex flex-wrap gap-2 shrink-0">
            {canContribute && !i.reschedule_requested_at && <button type="button" onClick={() => setMoving(i)} className={SECONDARY}>Demander un autre horaire</button>}
            <button type="button" onClick={() => downloadInterview(i)} className={SECONDARY}>Ajouter à mon agenda</button>
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="space-y-4">
      {ahead.length > 0 ? <Block title={`À venir (${ahead.length})`}>{ahead.map(item)}</Block> : <ExchangeEmpty title="Aucun entretien à venir" text="Vous serez prévenu dès qu'un entretien sera fixé." />}
      {others.length > 0 && <Block title={`Passés ou annulés (${others.length})`}>{others.map(item)}</Block>}
      {moving && <RescheduleDialog interview={moving} onClose={() => setMoving(null)} onSent={() => { setMoving(null); toast.success("Demande envoyée à l'équipe d'audit"); refetch() }} />}
    </div>
  )
}
