import { useState } from 'react'
import { Modal } from '../../../components/ui/Modal'
import { useCARVerification, type VerifyAction } from './useCARVerification'
import { CARResponse, Field, formatDate, Section } from './CARResponse'
import { ActionHistory } from '../action-plan/ActionHistory'
import { useActionEvents } from '../action-plan/useActionEvents'
import type { ActionPlanCAR } from '../../reports/generateActionPlanXLSX'

interface CARVerificationDialogProps {
  car: ActionPlanCAR | null
  canVerify: boolean
  onClose: () => void
  onChanged: () => void | Promise<void>
  contactNames?: Map<string, string>
}

const CLASS_LABEL: Record<string, string> = {
  major_nc: 'NC majeure',
  minor_nc: 'NC mineure',
  observation: 'Observation',
}

export function CARVerificationDialog({ car, canVerify, onClose, onChanged, contactNames }: CARVerificationDialogProps): JSX.Element | null {
  const { busy, verify } = useCARVerification(async () => { await onChanged(); onClose() })
  const [requireComment, setRequireComment] = useState<VerifyAction | null>(null)
  const [comment, setComment] = useState('')

  const history = useActionEvents(car?.id, car?.updated_at)

  if (!car) return null

  const canAct = canVerify && car.status === 'client_responded'
  const responsible = car.client_responsible_id ? contactNames?.get(car.client_responsible_id) : undefined

  const submitWithComment = async (): Promise<void> => {
    if (!requireComment) return
    if (comment.trim().length < 5) return
    const ok = await verify(car, requireComment, comment.trim())
    if (ok) { setComment(''); setRequireComment(null) }
  }

  return (
    <Modal open={!!car} onClose={onClose} title={`${car.code} — ${CLASS_LABEL[car.finding_classification] ?? car.finding_classification}`}>
      <div className="space-y-4">
        <Section title="Constat de l'auditeur">
          {car.control_code && (
            <p className="text-xs font-semibold text-forest-700 mb-1">{car.control_code} — {car.control_name ?? ''}</p>
          )}
          <p className="text-sm text-gray-700 whitespace-pre-line">{car.description}</p>
          {car.deadline && (
            <p className="text-xs text-gray-500 mt-2">Échéance demandée : {formatDate(car.deadline)}</p>
          )}
        </Section>

        {(car.finding?.recommendation || car.finding?.risk) && (
          <Section title="Recommandation">
            {car.finding?.risk && <Field label="Risque identifié" value={car.finding.risk} />}
            {car.finding?.recommendation && <Field label="Action à effectuer" value={car.finding.recommendation} />}
          </Section>
        )}

        <CARResponse car={car} responsible={responsible} />

        {canAct && requireComment === null && (
          <div className="grid grid-cols-3 gap-2 pt-2">
            <button onClick={() => void verify(car, 'accept')} disabled={busy}
              className="px-3 py-2 text-xs font-semibold text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-50">
              Accepter et clore
            </button>
            <button onClick={() => setRequireComment('request_precision')} disabled={busy}
              className="px-3 py-2 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 disabled:opacity-50">
              Demander pr&eacute;cision
            </button>
            <button onClick={() => setRequireComment('reject')} disabled={busy}
              className="px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-300 rounded-lg hover:bg-red-100 disabled:opacity-50">
              Rejeter
            </button>
          </div>
        )}

        {canAct && requireComment && (
          <div className="space-y-2 pt-2">
            <label className="block text-xs font-semibold text-gray-700">
              {requireComment === 'reject' ? 'Motif du rejet' : 'Précision attendue'} <span className="text-red-500">*</span>
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              className="w-full text-sm border border-gray-300 rounded-lg p-2 focus:border-forest-700 focus:ring-1 focus:ring-forest-700"
              placeholder="Min. 5 caractères"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => { setRequireComment(null); setComment('') }} disabled={busy}
                className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
                Annuler
              </button>
              <button onClick={() => void submitWithComment()} disabled={busy || comment.trim().length < 5}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-forest-700 rounded-lg hover:bg-forest-800 disabled:opacity-50">
                {busy ? 'Envoi...' : 'Confirmer'}
              </button>
            </div>
          </div>
        )}

        {!canAct && (
          <p className="text-[13px] text-gray-600">
            {car.status === 'open' && `En attente de la réponse du client${car.response_due_date ? `, demandée pour le ${formatDate(car.response_due_date)}` : ''}.`}
            {car.status === 'client_responded' && 'Le chef de mission ou l\'associé se prononce sur cette réponse.'}
            {car.status === 'verified' && 'Action corrective acceptée et clôturée.'}
            {car.status === 'closed' && 'Action clôturée.'}
          </p>
        )}

        <ActionHistory createdAt={car.created_at} history={history} viewer="team" />
      </div>
    </Modal>
  )
}
