import { ArrowRight } from 'lucide-react'
import { SECONDARY_BUTTON, PRIMARY_BUTTON } from '../../../components/ui/buttonStyles'
import { CONFORMITY_LABELS } from '../fieldwork/findings/conformityRules'
import { levelAfter, stateOf, type MissionObservation } from './observationState'

const LEVELS: Record<string, string> = CONFORMITY_LABELS
const PILL = 'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold'

export const KIND_LABEL = { reconsider: 'Demande de reconsidération', reserve: 'Réserve' } as const

function summary(o: MissionObservation, all: MissionObservation[]): string {
  const auditor = o.control.auditor ? ` par ${o.control.auditor.first_name} ${o.control.auditor.last_name}` : ''
  switch (stateOf(o, all)) {
    case 'to_examine': return o.reason
    case 'correcting': return `Retenue. Contrôle rouvert, à corriger${auditor}.`
    case 'reviewing': return 'Retenue. Le contrôle est corrigé, il reste à le relire.'
    case 'done':
      if (o.decision === 'changed') return 'Retenue. Le nouveau résultat a été envoyé au client.'
      return o.kind === 'reserve' ? `Conclusion maintenue. La réserve${o.response ? ' et votre réponse figurent' : ' figure'} dans le rapport.` : 'Conclusion maintenue.'
  }
}

function Levels({ o, all }: { o: MissionObservation; all: MissionObservation[] }): JSX.Element | null {
  const state = stateOf(o, all)
  if (state === 'correcting' || state === 'reviewing') return <span className={`${PILL} bg-gold-100 text-amber-900`}>{state === 'reviewing' ? 'À relire' : 'Correction en cours'}</span>
  const before = o.shown_level ? LEVELS[o.shown_level] : null
  const after = levelAfter(o, all)
  if (!before) return null
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className={`${PILL} bg-gray-100 text-gray-800`}>{before}</span>
      {state === 'done' && after && after !== o.shown_level && (
        <><ArrowRight size={14} aria-label="devient" className="text-gray-600" /><span className={`${PILL} bg-forest-100 text-forest-900`}>{LEVELS[after]}</span></>
      )}
    </span>
  )
}

interface ObservationRowProps {
  observation: MissionObservation
  all: MissionObservation[]
  onOpen: () => void
}

export function ObservationRow({ observation: o, all, onOpen }: ObservationRowProps): JSX.Element {
  const waiting = stateOf(o, all) === 'to_examine'
  const name = o.control.control?.name ?? 'Contrôle'
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
      <div className="min-w-0 flex-1 basis-64 space-y-1.5 text-[13px]">
        <p className="[overflow-wrap:anywhere]"><strong className="font-semibold text-gray-900">{o.control.control?.code} {name}</strong> <span className="text-gray-600">{KIND_LABEL[o.kind]}</span></p>
        <p className={`text-gray-700 [overflow-wrap:anywhere] ${waiting ? 'line-clamp-2' : ''}`}>{summary(o, all)}</p>
        <Levels o={o} all={all} />
      </div>
      <button type="button" onClick={onOpen} aria-label={`${waiting ? 'Examiner' : 'Voir'} l’observation sur ${name}`} className={`${waiting ? PRIMARY_BUTTON : SECONDARY_BUTTON} min-h-11 w-full sm:w-auto`}>{waiting ? 'Examiner' : 'Voir'}</button>
    </li>
  )
}
