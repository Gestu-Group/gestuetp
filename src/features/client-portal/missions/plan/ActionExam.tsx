import { useEffect, useRef } from 'react'
import { ArrowLeft } from 'lucide-react'
import { ActionHistory } from '../../../missions/action-plan/ActionHistory'
import { coveredBy } from '../../../missions/action-plan/planModel'
import { useActionEvents } from '../../../missions/action-plan/useActionEvents'
import { actionDueDate, isActionLate } from '../../../missions/action-plan/actionState'
import type { ActionPlanCAR } from '../../../reports/generateActionPlanXLSX'
import { formatDate } from '../results/clientResults'
import { Details, TeamMessage } from './ActionSections'
import { AnswerForm } from './AnswerForm'
import { actionTitle, classificationLabel, isAnswerLate, isSentBack, viewOf } from './clientPlan'
import { ProofForm } from './ProofForm'
import type { PlanContact } from './useClientPlan'

const ROLE = 'Une personne Contributeur ou Approbateur s\'en charge pour votre organisation.'
/** Ce que lit une personne qui n'a rien à envoyer à cette étape. */
const SIDE: Record<ActionPlanCAR['status'], { title: string; text: string }> = {
  open: { title: 'En attente de réponse', text: ROLE },
  client_responded: { title: 'Votre réponse est en cours d\'examen', text: 'Vous n\'avez rien à faire. Vous serez prévenu dès que l\'équipe d\'audit l\'aura acceptée ou aura demandé une précision.' },
  in_progress: { title: 'Action à réaliser', text: ROLE },
  proof_submitted: { title: 'Votre preuve est en cours de vérification', text: 'Vous n\'avez rien à faire. Vous serez prévenu dès que l\'équipe d\'audit l\'aura vérifiée.' },
  verified: { title: 'Action terminée', text: 'Vous n\'avez plus rien à envoyer ici.' },
  closed: { title: 'Action terminée', text: 'Vous n\'avez plus rien à envoyer ici.' },
  delivered: { title: 'Plan remis, sans suivi', text: 'Vous n\'avez rien à envoyer ici.' },
}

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
  const findings = coveredBy(car)
  const back = isSentBack(car)
  const canProve = view === 'a-realiser' && canContribute
  const due = actionDueDate(car)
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
        {view === 'a-realiser' && due && (
          <p className={`text-[13px] mt-1 ${isActionLate(car) ? 'font-semibold text-[#A93226]' : 'text-gray-600'}`}>
            {isActionLate(car) ? 'En retard : à terminer' : 'À terminer'} au plus tard le {formatDate(due)}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <div className="space-y-4 min-w-0">
          <TeamMessage car={car} />
          <Details title="Ce que demande l'équipe d'audit" items={[{ label: 'À faire', text: car.title }, { label: 'Échéance demandée', text: date(car.deadline) }]} />
          {findings.map((f, i) => (
            <Details key={i} title={findings.length > 1 ? `Écart ${i + 1} sur ${findings.length} : ${f.control_code ?? ''}` : 'Pourquoi cette action'} items={[
              { label: 'Contrôle', text: f.control_name }, { label: 'Constat', text: f.description }, { label: 'Risque', text: f.risk }, { label: 'Recommandation', text: f.recommendation },
            ]} />
          ))}
          {!canAnswer && car.client_action && (
            <Details title={view === 'a-repondre' || car.status === 'client_responded' ? 'Votre réponse' : 'Votre plan'} items={[
              { label: 'Action', text: car.client_action }, { label: 'Date prévue', text: date(car.client_target_date) },
              { label: 'Motif du délai', text: car.client_delay_reason }, { label: 'Responsable', text: responsible && (responsible.contact_name ?? responsible.email) },
              { label: 'Cause', text: car.client_root_cause },
            ]} />
          )}
        </div>
        <div className="space-y-4 min-w-0">
          <section className="bg-white border border-gray-200 rounded-xl p-5">
            <h3 className="text-[14px] font-bold text-gray-900">{canAnswer ? (back ? 'Compléter votre réponse' : 'Votre réponse') : canProve ? 'L\'action est terminée ?' : SIDE[car.status].title}</h3>
            <p className="text-[13.5px] text-gray-600 leading-relaxed mb-4 mt-0.5">
              {canProve ? 'Envoyez au moins une preuve. L\'équipe d\'audit vérifiera avant de clore l\'action.' : !canAnswer ? SIDE[car.status].text : back ? 'Votre dernière réponse est reprise ci-dessous. Complétez-la, puis renvoyez-la.' : 'Elle part directement à l\'équipe d\'audit.'}
            </p>
            {canProve && <ProofForm key={car.id} carId={car.id} onSent={onSent} onCancel={onBack} />}
            {canAnswer && <AnswerForm key={car.id} car={car} contacts={contacts} onSent={onSent} onCancel={onBack} />}
          </section>
          <ActionHistory createdAt={car.created_at} history={history} viewer="client" />
        </div>
      </div>
    </div>
  )
}
