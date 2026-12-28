import { useEffect, useRef } from 'react'
import { ArrowLeft } from 'lucide-react'
import { ActionHistory } from '../../../missions/action-plan/ActionHistory'
import { useActionEvents } from '../../../missions/action-plan/useActionEvents'
import type { ActionPlanCAR } from '../../../reports/generateActionPlanXLSX'
import { formatDate } from '../results/clientResults'
import { AnswerForm } from './AnswerForm'
import { actionTitle, classificationLabel, isAnswerLate, isSentBack, viewOf } from './clientPlan'
import type { PlanContact } from './useClientPlan'

function Details({ title, items }: { title: string; items: { label: string; text: string | null | undefined }[] }): JSX.Element {
  return (
    <section className="bg-white border border-gray-200 rounded-xl p-5">
      <h3 className="text-[14px] font-bold text-gray-900 mb-3">{title}</h3>
      <dl className="space-y-3">
        {items.filter((i) => i.text).map((i) => (
          <div key={i.label}>
            <dt className="text-[12.5px] font-semibold text-gray-600">{i.label}</dt>
            <dd className="text-[14px] text-gray-900 leading-relaxed whitespace-pre-wrap break-words">{i.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

const SIDE = {
  'en-examen': { title: 'Votre réponse est en cours d\'examen', text: 'Vous n\'avez rien à faire. Vous serez prévenu dès que l\'équipe d\'audit l\'aura acceptée ou aura demandé une précision.' },
  terminees: { title: 'Action terminée', text: 'L\'équipe d\'audit a accepté votre réponse. Vous n\'avez plus rien à envoyer ici.' },
  'a-repondre': { title: 'En attente de réponse', text: 'Une personne Contributeur ou Approbateur répond pour votre organisation.' },
} as const

interface Props {
  car: ActionPlanCAR
  contacts: PlanContact[]
  canContribute: boolean
  onBack: () => void
  onSent: () => void
}

export function ActionExam({ car, contacts, canContribute, onBack, onSent }: Props): JSX.Element {
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); window.scrollTo(0, 0) }, [car.id])
  const history = useActionEvents(car.id, car.updated_at)
  const view = viewOf(car)
  const back = isSentBack(car)
  const canAnswer = view === 'a-repondre' && canContribute
  const date = (iso: string | null): string | null => iso && formatDate(iso)
  const responsible = contacts.find((c) => c.id === car.client_responsible_id)

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-forest-700 hover:text-forest-900">
        <ArrowLeft size={15} aria-hidden="true" /> Toutes les actions
      </button>
      <header>
        <p className="font-mono text-[13px] font-semibold text-forest-700">{car.control_code ?? car.code}</p>
        <h2 ref={titleRef} tabIndex={-1} className="text-[19px] font-bold text-gray-900 break-words outline-none">{actionTitle(car)}</h2>
        <p className="text-[13px] text-gray-600 mt-1">{[classificationLabel(car), `Action ${car.code}`].filter(Boolean).join(', ')}</p>
        {view === 'a-repondre' && car.response_due_date && (
          <p className={`text-[13px] mt-1 ${isAnswerLate(car) ? 'font-semibold text-[#A93226]' : 'text-gray-600'}`}>
            {isAnswerLate(car) ? 'En retard : réponse attendue' : 'Réponse attendue'} le {formatDate(car.response_due_date)}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <div className="space-y-4 min-w-0">
          {back && (
            <section className="bg-gold-50 border border-gold-500 rounded-xl p-5">
              <h3 className="text-[14px] font-bold text-gray-900">{car.verification_status === 'rejected' ? 'Votre réponse n\'a pas été retenue' : 'L\'équipe d\'audit demande une précision'}</h3>
              <p className="text-[14px] text-gray-900 leading-relaxed whitespace-pre-wrap break-words mt-1">{car.verification_comment}</p>
              {car.verified_at && <p className="text-[12.5px] text-gray-700 mt-2">Le {formatDate(car.verified_at)}</p>}
            </section>
          )}
          <Details title="Ce que demande l'équipe d'audit" items={[
            { label: 'Recommandation', text: car.finding?.recommendation }, { label: 'Constat', text: car.description },
            { label: 'Risque', text: car.finding?.risk }, { label: 'Échéance demandée', text: date(car.deadline) },
          ]} />
          {!canAnswer && car.client_action && (
            <Details title="Votre réponse" items={[
              { label: 'Action', text: car.client_action }, { label: 'Date prévue', text: date(car.client_target_date) },
              { label: 'Motif du délai', text: car.client_delay_reason }, { label: 'Responsable', text: responsible && (responsible.contact_name ?? responsible.email) },
              { label: 'Cause', text: car.client_root_cause },
            ]} />
          )}
        </div>
        <div className="space-y-4 min-w-0">
          <section className="bg-white border border-gray-200 rounded-xl p-5">
            <h3 className="text-[14px] font-bold text-gray-900">{canAnswer ? (back ? 'Compléter votre réponse' : 'Votre réponse') : SIDE[view].title}</h3>
            <p className="text-[13.5px] text-gray-600 leading-relaxed mb-4 mt-0.5">
              {!canAnswer ? SIDE[view].text : back ? 'Votre dernière réponse est reprise ci-dessous. Complétez-la, puis renvoyez-la.' : 'Elle part directement à l\'équipe d\'audit.'}
            </p>
            {canAnswer && <AnswerForm key={car.id} car={car} contacts={contacts} onSent={onSent} onCancel={onBack} />}
          </section>
          <ActionHistory createdAt={car.created_at} history={history} viewer="client" />
        </div>
      </div>
    </div>
  )
}
