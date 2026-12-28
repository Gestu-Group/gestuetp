import { Modal } from '../../../components/ui/Modal'
import { ActionDecisions } from './ActionDecisions'
import { useCARVerification } from './useCARVerification'
import { CARResponse, Field, formatDate, Section } from './CARResponse'
import { actionDueDate } from '../action-plan/actionState'
import { ActionHistory } from '../action-plan/ActionHistory'
import { ProofFiles } from '../action-plan/ProofFiles'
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

function whereItStands(car: ActionPlanCAR, canVerify: boolean): string {
  switch (car.status) {
    case 'open': return `En attente de la réponse du client${car.response_due_date ? `, demandée pour le ${formatDate(car.response_due_date)}` : ''}.`
    case 'client_responded': return canVerify ? 'Si vous acceptez ce plan, le client réalise l\'action puis envoie une preuve.' : 'Le chef de mission ou l\'associé se prononce sur cette réponse.'
    case 'in_progress': return `Plan accepté. Le client doit réaliser l'action${actionDueDate(car) ? ` au plus tard le ${formatDate(actionDueDate(car))}` : ''}, puis envoyer une preuve.`
    case 'proof_submitted': return canVerify ? 'Le client déclare l\'action terminée. Vérifiez sa preuve.' : 'Le chef de mission ou l\'associé vérifie cette preuve.'
    case 'verified': return 'Action terminée.'
    case 'closed': return car.verification_comment ? `Action close sans preuve : ${car.verification_comment}` : 'Action clôturée.'
  }
}

export function CARVerificationDialog({ car, canVerify, onClose, onChanged, contactNames }: CARVerificationDialogProps): JSX.Element | null {
  const { busy, verify } = useCARVerification(async () => { await onChanged(); onClose() })
  const history = useActionEvents(car?.id, car?.updated_at)

  if (!car) return null

  const proof = history.events.filter((e) => e.kind === 'proof_submitted').at(-1)
  const responsible = car.client_responsible_id ? contactNames?.get(car.client_responsible_id) : undefined

  return (
    <Modal open={!!car} onClose={onClose} title={`${car.code} : ${CLASS_LABEL[car.finding_classification] ?? car.finding_classification}`}>
      <div className="space-y-4">
        <Section title="Constat de l'auditeur">
          {car.control_code && (
            <p className="text-xs font-semibold text-forest-700 mb-1">{car.control_code} : {car.control_name ?? ''}</p>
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

        {car.status === 'proof_submitted' && proof && (
          <Section title="Preuve à vérifier">
            {proof.body && <Field label="Commentaire du client" value={proof.body} />}
            <ProofFiles files={proof.proofs} />
          </Section>
        )}

        <p className="text-[13px] text-gray-700">{whereItStands(car, canVerify)}</p>
        {canVerify && <ActionDecisions status={car.status} busy={busy} onDecide={(action, comment) => verify(car, action, comment)} />}

        <ActionHistory createdAt={car.created_at} history={history} viewer="team" />
      </div>
    </Modal>
  )
}
