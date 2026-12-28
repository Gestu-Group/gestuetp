import type { ReactNode } from 'react'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'
import { isAfterDeadline } from '../action-plan/actionState'

interface CARResponseProps {
  car: ActionPlanCAR
  /** Personne désignée par le client. */
  responsible: string | undefined
}

/** Réponse du client à une action corrective, avec son motif si la date dépasse l'échéance. */
export function CARResponse({ car, responsible }: CARResponseProps): JSX.Element | null {
  if (!car.client_root_cause && !car.client_action && !car.client_target_date) return null
  return (
    <Section title="Réponse du client">
      {car.client_root_cause && <Field label="Cause racine" value={car.client_root_cause} />}
      {car.client_action && <Field label="Action prévue" value={car.client_action} />}
      {car.client_target_date && <Field label="Date proposée" value={formatDate(car.client_target_date)} />}
      {responsible && <Field label="Responsable" value={responsible} />}
      {isAfterDeadline(car) && (
        <div className="bg-gold-50 border border-gold-500 rounded-lg p-3">
          <p className="text-[13px] font-semibold text-gray-900">Cette date dépasse l&apos;échéance demandée ({formatDate(car.deadline)})</p>
          <p className="text-[13px] text-gray-900 whitespace-pre-line break-words">{car.client_delay_reason ?? 'Aucun motif indiqué.'}</p>
        </div>
      )}
    </Section>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <div className="border border-gray-200 rounded-lg p-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 mb-2">{title}</p>
      {children}
    </div>
  )
}

export function Field({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="mb-2 last:mb-0">
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="text-sm text-gray-700 whitespace-pre-line">{value}</p>
    </div>
  )
}

export function formatDate(d: string | null): string {
  if (!d) return ''
  const date = new Date(d)
  if (Number.isNaN(date.getTime())) return d
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
