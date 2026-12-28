import { ArrowRight } from 'lucide-react'
import { useAuth } from '../../../hooks/useAuth'
import { CONFORMITY_LEVELS } from '../mission-constants'
import type { MissionContest, MissionReserve, ResultContestsApi } from './useResultContests'

const formatDate = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

function progress(c: MissionContest): { label: string; className: string } {
  if (!c.latest) return { label: 'Répondu', className: 'bg-gray-100 text-gray-700' }
  if (c.control.status === 'approved') return { label: 'Validé ensuite par le client', className: 'bg-forest-50 text-forest-700' }
  if (c.control.status === 'in_review') return { label: 'Renvoyé, attend le client', className: 'bg-forest-50 text-forest-700' }
  if (c.control.status === 'submitted') return { label: 'À relire avant renvoi', className: 'bg-gold-50 text-[#7A5C10]' }
  return { label: 'À corriger et à répondre', className: 'bg-red-50 text-[#A93226]' }
}

function ControlTitle({ control }: { control: MissionReserve['control'] }): JSX.Element {
  return (
    <p className="text-[13.5px] font-semibold text-gray-900 break-words">
      <span className="font-mono text-forest-700">{control.control?.code}</span> {control.control?.name}
    </p>
  )
}

function ContestItem({ contest, mine, onOpen }: { contest: MissionContest; mine: boolean; onOpen: (controlId: string) => void }): JSX.Element {
  const { control } = contest
  const step = progress(contest)
  const pending = contest.latest && (control.status === 'draft' || control.status === 'rejected')
  const author = control.auditor ? `${control.auditor.first_name} ${control.auditor.last_name}` : null
  const level = CONFORMITY_LEVELS.find((l) => l.key === contest.shown_level)?.label
  return (
    <li className="p-4 space-y-2">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <ControlTitle control={control} />
        <span className={`text-[12px] font-semibold rounded-full px-2.5 py-0.5 ${step.className}`}>{step.label}</span>
      </div>
      <p className="text-[12.5px] text-gray-600">
        Contesté le {formatDate(contest.contested_at)}{level && `, niveau transmis : ${level}`}{author && `. Contrôle confié à ${author}`}
      </p>
      <p className="text-[13.5px] text-gray-900 whitespace-pre-wrap break-words">{contest.reason}</p>
      {contest.response && (
        <div className="border-l-2 border-forest-300 pl-3">
          <p className="text-[12.5px] font-semibold text-forest-700">Réponse de l&apos;équipe</p>
          <p className="text-[13.5px] text-gray-900 whitespace-pre-wrap break-words">{contest.response}</p>
        </div>
      )}
      {/* Le brouillon d'un collègue ne s'ouvre pas dans les Travaux : seul son auteur le corrige. */}
      {contest.latest && ((pending && mine) || control.status === 'submitted') && (
        <button type="button" onClick={() => onOpen(contest.assessment_id)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-forest-700 text-white text-[13px] font-semibold hover:bg-forest-900">
          {pending ? 'Corriger et répondre' : 'Ouvrir le contrôle'} <ArrowRight size={14} aria-hidden="true" />
        </button>
      )}
    </li>
  )
}

/** Contestations du client réunies, avec leur avancement, et ses validations avec réserve. */
export function ResultContestsPanel({ data, onOpenControl }: { data: ResultContestsApi; onOpenControl: (assessmentId: string) => void }): JSX.Element | null {
  const { profile } = useAuth()
  const { contests, reserves, loading, error, refetch } = data
  if (loading) return null
  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-[13.5px] text-[#A93226] flex items-center justify-between gap-3 flex-wrap">
        Les contestations du client n&apos;ont pas pu être chargées.
        <button type="button" onClick={refetch} className="font-semibold underline">Réessayer</button>
      </div>
    )
  }
  return (
    <>
      <section className="rounded-xl border border-gray-200 bg-white">
        <div className="p-5 border-b border-gray-200">
          <h3 className="text-[14px] font-bold text-gray-900">Contestations du client ({contests.length})</h3>
          <p className="text-[13px] text-gray-600">Chaque contestation demande une réponse. Le client la reçoit avec le résultat renvoyé.</p>
        </div>
        {contests.length === 0
          ? <p className="p-5 text-[13.5px] text-gray-600">Le client n&apos;a contesté aucun résultat.</p>
          : <ul className="divide-y divide-gray-100">{contests.map((c) => <ContestItem key={c.id} contest={c} mine={c.control.auditor_id === profile?.id} onOpen={onOpenControl} />)}</ul>}
      </section>
      {reserves.length > 0 && (
        <section className="rounded-xl border border-gray-200 bg-white">
          <h3 className="p-5 border-b border-gray-200 text-[14px] font-bold text-gray-900">Validés avec réserve ({reserves.length})</h3>
          <ul className="divide-y divide-gray-100">
            {reserves.map((r) => (
              <li key={r.id} className="p-4 space-y-1">
                <ControlTitle control={r.control} />
                <p className="text-[12.5px] text-gray-600">Le {formatDate(r.created_at)}</p>
                <p className="text-[13.5px] text-gray-900 whitespace-pre-wrap break-words">{r.comment}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
