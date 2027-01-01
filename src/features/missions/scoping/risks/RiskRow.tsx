import { Flag } from 'lucide-react'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { MISSION_RISK_LEVELS } from '../../../../lib/constants'
import { plural } from '../../../../lib/plural'
import { TEXT_LINK } from '../../frame/frameStyles'
import type { ControlInfo } from '../controls/controlIndex'
import { ROW_BUTTON, TAG } from '../formStyles'
import type { ScopingRisk } from '../useScopingData'

interface RiskRowProps {
  risk: ScopingRisk
  /** Contrôles reliés et toujours audités. */
  controls: ControlInfo[]
  canEdit: boolean
  onEdit: () => void
  onLink: () => void
  onPromote: () => void
}

export function RiskRow({ risk, controls, canEdit, onEdit, onLink, onPromote }: RiskRowProps): JSX.Element {
  const level = MISSION_RISK_LEVELS.find((l) => l.value === risk.risk_level)
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-60 text-[13px]">
          <p className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{risk.title} {level && <span className={`${TAG} ml-1 ${level.tone}`}>{level.label}</span>}</p>
          {risk.source && <p className="text-gray-600">Origine : {risk.source}</p>}
          {risk.description && <p className="mt-1 whitespace-pre-line text-gray-800">{risk.description}</p>}
        </div>
        {canEdit && <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON}`} aria-label={`Modifier le risque ${risk.title}`} onClick={onEdit}>Modifier</button>}
      </div>
      {controls.length === 0 ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-gold-500 bg-gold-50 p-3 text-[13px]">
          <p className="min-w-0 flex-1 basis-48 text-gray-700"><strong className="block font-semibold text-gray-900">Aucun contrôle relié</strong>Ce risque ne change pas encore le travail de vos auditeurs.</p>
          {canEdit && <button type="button" className={`${PRIMARY_BUTTON} min-h-11`} aria-label={`Relier des contrôles à ${risk.title}`} onClick={onLink}>Relier des contrôles</button>}
        </div>
      ) : (
        <div className="mt-3">
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-gray-900"><Flag size={14} aria-hidden="true" /> {plural(controls.length, 'contrôle à examiner en premier', 'contrôles à examiner en premier')}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {controls.map((c) => <li key={c.id} className="rounded-lg border border-gray-300 px-2.5 py-1 text-[13px] text-gray-900"><strong className="font-semibold">{c.code}</strong> {c.name}</li>)}
          </ul>
        </div>
      )}
      {risk.promoted_at ? <p className="mt-2 text-[13px] text-gray-600">Ajouté au registre des risques</p>
        : <button type="button" className={`${TEXT_LINK} mt-2`} onClick={onPromote}>Ajouter au registre des risques</button>}
    </li>
  )
}
