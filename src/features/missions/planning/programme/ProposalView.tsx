import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../../../../components/ui/buttonStyles'
import { plural } from '../../../../lib/plural'
import { CARD, CARD_TITLE, TEXT_LINK } from '../../frame/frameStyles'
import type { ControlInfo } from '../../scoping/controls/controlIndex'
import { CHECK, TAG } from '../../scoping/formStyles'
import { LoadCard } from './LoadCard'
import type { Assignee, Change, PriorityControl } from './planningModel'

interface ProposalViewProps {
  changes: Change[]
  index: Map<string, ControlInfo>
  priority: Map<string, PriorityControl>
  people: Assignee[]
  names: Map<string, string>
  excluded: number
  busy: boolean
  onApply: (changes: Change[]) => Promise<void>
  onBack: () => void
}

const FIRST = 10

/** Répartition proposée : rien n'est enregistré avant « Appliquer ». */
export function ProposalView({ changes, index, priority, people, names, excluded, busy, onApply, onBack }: ProposalViewProps): JSX.Element {
  // Un contrôle déjà confié à quelqu'un ne change de mains que si on le coche.
  const [kept, setKept] = useState(() => new Set(changes.filter((c) => c.from === null).map((c) => c.controlId)))
  const [all, setAll] = useState(false)
  const chosen = changes.filter((c) => kept.has(c.controlId))
  const after = people.map((p) => ({ ...p, load: p.load + chosen.filter((c) => c.to === p.id).length }))
  const name = (id: string): string => people.find((p) => p.id === id)?.name ?? names.get(id) ?? 'Personne retirée'
  const toggle = (id: string, on: boolean): void => setKept((k) => { const next = new Set(k); if (on) next.add(id); else next.delete(id); return next })
  const shown = all ? changes : changes.slice(0, FIRST)

  return (
    <div className="space-y-4">
      <button type="button" className={`${TEXT_LINK} min-h-11 gap-1.5`} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Programme</button>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className={CARD}>
          <div className="flex items-baseline justify-between gap-3"><h2 className={CARD_TITLE}>Répartition proposée</h2><span className="shrink-0 text-[13px] text-gray-700">{plural(changes.length, 'changement', 'changements')}</span></div>
          <p className="mt-1 text-[13px] text-gray-700">Rien n&rsquo;est enregistré pour le moment. Décochez ce que vous ne voulez pas appliquer.{excluded > 0 && ` ${excluded > 1 ? `Les ${excluded} contrôles exclus` : 'Le contrôle exclu'} au cadrage ${excluded > 1 ? 'ne sont pas proposés' : 'n’est pas proposé'}.`}</p>
          <ul className="mt-3 divide-y divide-gray-200">
            {shown.map((c) => {
              const info = index.get(c.controlId)
              const level = priority.get(c.controlId)?.level
              return (
                <li key={c.controlId}>
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 py-3 text-[13px]">
                    <input type="checkbox" className={CHECK} checked={kept.has(c.controlId)} onChange={(e) => toggle(c.controlId, e.target.checked)} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-gray-900">{info?.name} {level && <span className={`${TAG} ml-1 ${level.tone}`}>Risque {level.label.toLowerCase()}</span>}</span>
                      <span className="block text-gray-600">{info?.code}, {info?.domain}</span>
                      <span className="block text-gray-800">{c.from ? name(c.from) : 'Sans responsable'} devient <strong className="font-semibold">{name(c.to)}</strong></span>
                      {c.from && <span className="block font-medium text-gray-900">Change une affectation existante</span>}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          {shown.length < changes.length && <button type="button" className={`${TEXT_LINK} min-h-11`} onClick={() => setAll(true)}>Afficher les {changes.length - shown.length} autres</button>}
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-gray-200 pt-4">
            <p className="flex-1 basis-48 text-[13px] text-gray-700">{plural(chosen.length, 'changement coché', 'changements cochés')} sur {changes.length}</p>
            <button type="button" className={`${SECONDARY_BUTTON} min-h-11 w-full sm:w-auto`} onClick={onBack}>Annuler</button>
            <button type="button" className={`${PRIMARY_BUTTON} min-h-11 w-full sm:w-auto`} disabled={busy || chosen.length === 0} onClick={() => void onApply(chosen)}>{busy ? 'Enregistrement...' : `Appliquer ${plural(chosen.length, 'changement', 'changements')}`}</button>
          </div>
        </section>
        <div className="space-y-5">
          <LoadCard title="Charge après application" people={after} />
          <section className={CARD}><h2 className={CARD_TITLE}>Pourquoi cette répartition</h2><p className="mt-2 text-[13px] text-gray-700">Elle équilibre la charge et garde un même domaine pour une même personne.</p></section>
        </div>
      </div>
    </div>
  )
}
