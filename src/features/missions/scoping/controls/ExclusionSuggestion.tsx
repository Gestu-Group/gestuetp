import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { CARD_TITLE } from '../../frame/frameStyles'

interface ExclusionSuggestionProps {
  control: { code: string; name: string }
  question: string
  answer: string
  reason: string
  /** Autres suggestions à examiner ensuite. */
  others: number
  showPortal: boolean
  disabled: boolean
  onExclude: () => void
  onChangeReason: () => void
  onKeep: () => void
}

export function ExclusionSuggestion({ control, question, answer, reason, others, showPortal, disabled, onExclude, onChangeReason, onKeep }: ExclusionSuggestionProps): JSX.Element {
  return (
    <section className="rounded-xl border border-forest-300 bg-forest-50 p-5">
      <h2 className={CARD_TITLE}>Une réponse {showPortal ? 'du client' : 'au questionnaire'} suggère une exclusion</h2>
      <p className="mt-2 text-[13px] text-gray-900"><strong className="font-semibold">{control.name}, {control.code}.</strong> {question} Réponse : « {answer} »</p>
      <p className="mt-1 text-[13px] text-gray-700">Motif proposé : {reason}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={`${PRIMARY_BUTTON} min-h-11`} disabled={disabled} onClick={onExclude}>Exclure avec ce motif</button>
        <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={disabled} onClick={onChangeReason}>Changer le motif</button>
        <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={disabled} onClick={onKeep}>Garder le contrôle</button>
      </div>
      {others > 0 && <p className="mt-3 text-[13px] text-gray-700">{others > 1 ? `${others} autres suggestions suivent.` : 'Une autre suggestion suit.'}</p>}
    </section>
  )
}
