import { useState } from 'react'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { MISSION_RISK_LEVELS } from '../../../../lib/constants'
import { plural } from '../../../../lib/plural'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { TAG } from '../formStyles'
import type { RiskDraft } from '../useScopingActions'

interface RiskProposalsProps {
  proposals: RiskDraft[]
  saving: boolean
  onAccept: (risk: RiskDraft) => Promise<string | null>
  onReview: (risk: RiskDraft) => void
  onDismiss: (risk: RiskDraft) => void
}

/** Risques proposés d'après le questionnaire. Rien n'est enregistré sans l'accord de l'auditeur. */
export function RiskProposals({ proposals, saving, onAccept, onReview, onDismiss }: RiskProposalsProps): JSX.Element {
  const [error, setError] = useState<string | null>(null)
  return (
    <section className={CARD}>
      <h2 className={CARD_TITLE}>{plural(proposals.length, 'risque proposé', 'risques proposés')} d&rsquo;après le questionnaire</h2>
      <p className="mt-1 text-[13px] text-gray-600">Ajoutez ceux que vous retenez. Les autres ne sont pas conservés.</p>
      {error && <p role="alert" className="mt-2 text-[13px] font-semibold text-red-700">{error}</p>}
      <ul className="mt-2 divide-y divide-gray-200">
        {proposals.map((p) => {
          const level = MISSION_RISK_LEVELS.find((l) => l.value === p.level)
          return (
            <li key={p.title} className="py-3 text-[13px]">
              <p className="font-semibold text-gray-900">{p.title} {level && <span className={`${TAG} ml-1 ${level.tone}`}>{level.label}</span>}</p>
              {p.description && <p className="mt-1 text-gray-800">{p.description}</p>}
              <p className="mt-1 text-gray-600">{p.controlIds.length > 0 ? `${plural(p.controlIds.length, 'contrôle proposé', 'contrôles proposés')} à examiner en premier` : 'Aucun contrôle proposé'}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={`${PRIMARY_BUTTON} min-h-11`} disabled={saving} aria-label={`Ajouter ${p.title}`} onClick={() => void onAccept(p).then(setError)}>Ajouter</button>
                <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={saving} aria-label={`Modifier puis ajouter ${p.title}`} onClick={() => onReview(p)}>Modifier d&rsquo;abord</button>
                <button type="button" className={`${SECONDARY_BUTTON} min-h-11`} disabled={saving} aria-label={`Ne pas retenir ${p.title}`} onClick={() => onDismiss(p)}>Ne pas retenir</button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
