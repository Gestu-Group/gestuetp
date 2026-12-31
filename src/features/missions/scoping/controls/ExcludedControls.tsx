import { SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { CARD, CARD_TITLE } from '../../frame/frameStyles'
import { longDate } from '../../frame/missionDates'
import { ROW_BUTTON } from '../formStyles'
import type { ScopeExclusion } from '../useScopingData'
import type { ControlInfo } from './controlIndex'

interface ExcludedControlsProps {
  exclusions: ScopeExclusion[]
  controls: Map<string, ControlInfo>
  canEdit: boolean
  saving: boolean
  onInclude: (exclusion: ScopeExclusion) => void
}

function origin(e: ScopeExclusion): string {
  const who = e.excluder ? ` par ${e.excluder.first_name} ${e.excluder.last_name}` : ''
  return `Exclu${who} le ${longDate(e.created_at)}${e.from_client_answer ? ', d’après une réponse du client' : ''}`
}

export function ExcludedControls({ exclusions, controls, canEdit, saving, onInclude }: ExcludedControlsProps): JSX.Element {
  return (
    <section className={CARD}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={CARD_TITLE}>Contrôles exclus</h2>
        <span className="shrink-0 text-[13px] text-gray-700">{exclusions.length === 0 ? 'Aucun' : exclusions.length > 1 ? `${exclusions.length} exclus` : '1 exclu'}</span>
      </div>
      {exclusions.length === 0 ? <p className="mt-2 text-[13px] text-gray-700">Tous les contrôles du référentiel sont audités.</p> : (
        <ul className="mt-2 divide-y divide-gray-200">
          {exclusions.map((e) => {
            const c = controls.get(e.control_id)
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1 basis-60 text-[13px]">
                  <p className="font-semibold text-gray-900">{c?.name ?? 'Contrôle retiré du référentiel'}</p>
                  {c && <p className="text-gray-600">{c.code}, {c.domain}</p>}
                  <p className="mt-1 text-gray-900 [overflow-wrap:anywhere]"><strong className="font-semibold">Motif :</strong> {e.reason}</p>
                  <p className="text-gray-600">{origin(e)}</p>
                </div>
                {canEdit && <button type="button" className={`${SECONDARY_BUTTON} ${ROW_BUTTON}`} aria-label={`Remettre ${c?.name ?? 'ce contrôle'}`} disabled={saving} onClick={() => onInclude(e)}>Remettre</button>}
              </li>
            )
          })}
        </ul>
      )}
      {exclusions.length > 0 && <p className="mt-2 text-[13px] text-gray-600">Les motifs figurent dans la note de cadrage.</p>}
    </section>
  )
}
