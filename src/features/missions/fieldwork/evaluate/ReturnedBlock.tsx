import { AREA, HINT, LABEL } from '../../scoping/formStyles'
import { longDate } from '../../frame/missionDates'
import { useValidationTimeline } from '../right-rail/useValidationTimeline'

interface ReturnedBlockProps {
  assessmentId: string
  correction: string
  onCorrection: (text: string) => void
}

/** Contrôle renvoyé : qui, pourquoi, et ce que l'auditeur a corrigé. */
export function ReturnedBlock({ assessmentId, correction, onCorrection }: ReturnedBlockProps): JSX.Element {
  const { validations, validatorMap, loading } = useValidationTimeline(assessmentId)
  const last = validations.filter((v) => v.decision === 'rejected').at(-1)
  const by = last ? validatorMap.get(last.validated_by) : undefined
  const name = by ? [by.first_name, by.last_name].filter(Boolean).join(' ') : ''
  return (
    <section className="space-y-4">
      <div className="rounded-lg border border-red-700 bg-red-50 p-4 text-[13px] text-gray-900">
        <h3 className="font-bold">{loading ? 'Ce contrôle vous a été renvoyé' : `${name || 'Le relecteur'} vous a renvoyé ce contrôle`}</h3>
        {last?.comment && <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{last.comment}</p>}
        {last && <p className="mt-1 text-gray-700">Le {longDate(last.created_at)}</p>}
      </div>
      <label className={LABEL}>Ce que vous avez corrigé <span className="font-normal text-gray-600">(facultatif)</span>
        <textarea rows={2} maxLength={2000} value={correction} onChange={(e) => onCorrection(e.target.value)} className={`${AREA} font-normal`} />
        <span className={`${HINT} mt-1 block font-normal`}>La personne qui relit verra ce texte.</span>
      </label>
    </section>
  )
}
