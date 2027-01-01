import { useRef, useState, type ReactNode } from 'react'
import { isRemovedEmail } from '../../../accounts/portalState'
import { todayIso } from '../../../missions/action-plan/actionState'
import type { ActionPlanCAR } from '../../../reports/generateActionPlanXLSX'
import { formatDate, plural } from '../results/clientResults'
import { answerProblems, isSentBack, needsDelayReason, type ActionAnswer, type AnswerField } from './clientPlan'
import { useActionAnswer } from './useActionAnswer'
import type { PlanContact } from './useClientPlan'

const MAX = 2000
const box = (invalid: boolean): string => `w-full px-3 py-2 rounded-lg border bg-white text-[14px] ${invalid ? 'border-[#A93226]' : 'border-gray-400'}`

interface FieldProps { id: string; label: string; help?: string; problem?: string; children: ReactNode }

function Field({ id, label, help, problem, children }: FieldProps): JSX.Element {
  return (
    <div>
      <label htmlFor={id} className="block text-[13.5px] font-semibold text-gray-900">{label}</label>
      {help && <p id={`${id}-aide`} className="text-[12.5px] text-gray-600 mb-1.5">{help}</p>}
      {children}
      {problem && <p id={`${id}-erreur`} className="text-[12.5px] font-semibold text-[#A93226] mt-1">{problem}</p>}
    </div>
  )
}

interface Props {
  car: ActionPlanCAR
  contacts: PlanContact[]
  onSent: () => void
  onCancel: () => void
}

export function AnswerForm({ car, contacts, onSent, onCancel }: Props): JSX.Element {
  const [answer, setAnswer] = useState<ActionAnswer>({
    action: car.client_action ?? '', targetDate: car.client_target_date ?? '', delayReason: car.client_delay_reason ?? '',
    responsibleId: car.client_responsible_id ?? '', rootCause: car.client_root_cause ?? '',
  })
  const [checked, setChecked] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const { sending, error, send } = useActionAnswer()
  const problems = checked ? answerProblems(answer, car.deadline) : {}
  const missing = Object.keys(problems).length
  const isLate = needsDelayReason(answer.targetDate, car.deadline)
  const set = (change: Partial<ActionAnswer>): void => setAnswer((prev) => ({ ...prev, ...change }))
  const describe = (field: AnswerField, help = true): { id: string; 'aria-invalid': boolean; 'aria-describedby': string } => ({
    id: `plan-${field}`, 'aria-invalid': Boolean(problems[field]), 'aria-describedby': `${help ? `plan-${field}-aide ` : ''}plan-${field}-erreur`,
  })

  const submit = async (): Promise<void> => {
    setChecked(true)
    const first = Object.keys(answerProblems(answer, car.deadline))[0]
    if (first) { formRef.current?.querySelector<HTMLElement>(`#plan-${first}`)?.focus(); return }
    if (await send(car.id, answer)) onSent()
  }

  return (
    <form ref={formRef} noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      {(missing > 0 || error) && (
        <div role="alert" className="rounded-lg bg-red-50 border border-red-200 p-3 text-[13px] text-[#A93226]">
          <p className="font-semibold">{missing > 0 ? `${plural(missing, 'champ', 'champs')} à corriger` : 'Votre réponse n\'est pas partie'}</p>
          <p>{missing > 0 ? 'Corrigez ce qui est signalé pour envoyer votre réponse.' : `Votre texte est conservé. ${error}`}</p>
        </div>
      )}
      <Field id="plan-action" label="Que comptez-vous faire ?" help="Dites l'action, pas seulement l'intention." problem={problems.action}>
        <textarea {...describe('action')} rows={4} maxLength={MAX} value={answer.action} disabled={sending} className={box(Boolean(problems.action))}
          onChange={(e) => set({ action: e.target.value })} />
      </Field>
      <Field id="plan-targetDate" label="Pour quelle date ?" problem={problems.targetDate}
        help={car.deadline ? `L'équipe d'audit demande le ${formatDate(car.deadline)} au plus tard.` : 'L\'équipe d\'audit n\'a pas fixé d\'échéance.'}>
        <input type="date" {...describe('targetDate')} min={todayIso()} value={answer.targetDate} disabled={sending} className={box(Boolean(problems.targetDate))}
          onChange={(e) => set({ targetDate: e.target.value })} />
      </Field>
      {isLate && (
        <div className="rounded-lg bg-gold-50 border border-gold-500 p-3 space-y-3">
          <p role="status" className="text-[13px] text-gray-900"><strong>Cette date dépasse l&apos;échéance demandée.</strong> Vous pouvez la proposer : l&apos;équipe d&apos;audit décidera.</p>
          <Field id="plan-delayReason" label="Pourquoi ce délai ?" problem={problems.delayReason}>
            <textarea {...describe('delayReason', false)} rows={3} maxLength={MAX} value={answer.delayReason} disabled={sending} className={box(Boolean(problems.delayReason))}
              onChange={(e) => set({ delayReason: e.target.value })} />
          </Field>
        </div>
      )}
      {contacts.length > 0 && (
        <Field id="plan-responsable" label="Qui s'en charge ? (facultatif)">
          <select id="plan-responsable" value={answer.responsibleId} disabled={sending} className={box(false)} onChange={(e) => set({ responsibleId: e.target.value })}>
            <option value="">Choisir une personne</option>
            {contacts.filter((c) => !isRemovedEmail(c.email)).map((c) => <option key={c.id} value={c.id}>{c.contact_name ?? c.email}</option>)}
          </select>
        </Field>
      )}
      <Field id="plan-cause" label="Pourquoi est-ce arrivé ? (facultatif)" help="La cause aide à éviter que le problème revienne.">
        <textarea id="plan-cause" aria-describedby="plan-cause-aide" rows={3} maxLength={MAX} value={answer.rootCause} disabled={sending} className={box(false)}
          onChange={(e) => set({ rootCause: e.target.value })} />
      </Field>
      <button type="submit" disabled={sending} className="w-full px-4 py-2.5 rounded-lg bg-forest-700 text-white text-[14px] font-semibold hover:bg-forest-900 disabled:opacity-60">
        {sending ? 'Envoi en cours' : error ? 'Réessayer l\'envoi' : isSentBack(car) ? 'Renvoyer ma réponse' : 'Envoyer ma réponse'}
      </button>
      <button type="button" onClick={onCancel} disabled={sending} className="w-full px-4 py-2.5 rounded-lg border border-gray-300 bg-white text-gray-900 text-[14px] font-semibold hover:border-forest-700 disabled:opacity-60">Annuler</button>
      <p className="text-[12.5px] text-gray-600 leading-relaxed">Vous ne pourrez plus modifier votre réponse pendant son examen.</p>
    </form>
  )
}
