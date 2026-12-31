import { plural } from '../../../../lib/plural'
import type { DomainWithControls } from '../../../frameworks/useFrameworkDetail'
import { CARD, CARD_TITLE, TEXT_LINK } from '../../frame/frameStyles'
import type { ControlInfo } from '../../scoping/controls/controlIndex'
import { LoadCard } from './LoadCard'
import { OtherControls } from './OtherControls'
import type { Assignee, PriorityControl } from './planningModel'
import { PriorityBlock } from './PriorityBlock'

interface ProgrammePartProps {
  domains: DomainWithControls[]
  index: Map<string, ControlInfo>
  priority: PriorityControl[]
  holders: Map<string, string>
  names: Map<string, string>
  people: Assignee[]
  busy: boolean
  canEdit: boolean
  /** Résumés des autres onglets. */
  interviews: string | null
  team: string | null
  onAssign: (controlIds: string[], auditorId: string) => Promise<boolean>
  onOpen: (tab: 'interviews' | 'team') => void
}

export function ProgrammePart({ domains, index, priority, holders, names, people, busy, canEdit, interviews, team, onAssign, onOpen }: ProgrammePartProps): JSX.Element {
  const first = new Set(priority.map((c) => c.id))
  const others = [...index.values()].filter((c) => !first.has(c.id))
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        {priority.length > 0 && <PriorityBlock controls={priority} holders={holders} names={names} people={people} disabled={busy || !canEdit} onAssign={(ids, a) => void onAssign(ids, a)} />}
        {others.length > 0 && <OtherControls title={priority.length > 0 ? 'Autres contrôles' : 'Contrôles'} controls={others} holders={holders} names={names} people={people} disabled={busy} canEdit={canEdit} onAssign={onAssign} />}
      </div>
      <div className="space-y-5">
        <LoadCard title="Charge de l’équipe" people={people} />
        <section className={CARD}>
          <h2 className={CARD_TITLE}>Programme de travail</h2>
          <ul className="mt-2 divide-y divide-gray-200 text-[13px]">
            {domains.map((d) => <li key={d.id} className="flex justify-between gap-3 py-2"><span className="font-medium text-gray-900">{d.name}</span><span className="shrink-0 text-gray-700">{d.controls.filter((c) => holders.has(c.id)).length} sur {plural(d.controls.length, 'affecté', 'affectés')}</span></li>)}
          </ul>
        </section>
        {interviews !== null && <section className={CARD}><h2 className={CARD_TITLE}>Entretiens</h2><p className="mt-2 text-[13px] text-gray-700">{interviews}</p><button type="button" className={`${TEXT_LINK} mt-2`} onClick={() => onOpen('interviews')}>Voir les entretiens</button></section>}
        {team && <section className={CARD}><h2 className={CARD_TITLE}>Équipe</h2><p className="mt-2 text-[13px] text-gray-700">{team}</p><button type="button" className={`${TEXT_LINK} mt-2`} onClick={() => onOpen('team')}>Voir les déclarations</button></section>}
      </div>
    </div>
  )
}
