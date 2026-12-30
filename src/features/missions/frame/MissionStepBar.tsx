import { useState } from 'react'
import { Check, LayoutGrid } from 'lucide-react'
import type { MissionTab } from '../missionTab'
import { stepOfTab, type MissionStep } from './missionSteps'

interface MissionStepBarProps {
  steps: MissionStep[]
  activeTab: MissionTab
  onOpen: (tab: MissionTab) => void
}

const DOT = {
  done: 'bg-forest-700 text-white',
  current: 'bg-gold-500 text-forest-900',
  open: 'border-2 border-forest-700 bg-white text-forest-700',
  upcoming: 'border-2 border-gray-400 bg-white text-gray-600',
} as const

function StepDot({ step, index }: { step: MissionStep; index: number }): JSX.Element {
  return (
    <span aria-hidden="true" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${DOT[step.state]}`}>
      {step.state === 'done' ? <Check size={15} /> : index + 1}
    </span>
  )
}

function StepText({ step }: { step: MissionStep }): JSX.Element {
  return (
    <span className="min-w-0 text-left leading-tight">
      <span className="block text-[13px] font-semibold text-gray-900">{step.label}</span>
      <span className="block text-xs text-gray-600">{step.detail}</span>
    </span>
  )
}

/** Étapes de la mission : barre complète si la place suffit, sinon liste dépliable. */
export function MissionStepBar({ steps, activeTab, onOpen }: MissionStepBarProps): JSX.Element {
  const [listOpen, setListOpen] = useState(false)
  const active = stepOfTab(activeTab)
  const currentIndex = Math.max(0, steps.findIndex((s) => s.state === 'current' || (s.key === 'closure' && s.state === 'done')))
  const current = steps[currentIndex]
  const open = (tab: MissionTab): void => { setListOpen(false); onOpen(tab) }
  const isOverview = active === 'overview'

  const item = (key: string, content: JSX.Element, tab: MissionTab, reachable: boolean, inBar: boolean): JSX.Element => {
    const selected = active === key
    const look = inBar
      ? `border-b-[3px] px-2.5 py-2 ${selected ? 'border-forest-700 bg-forest-50' : 'border-transparent'}`
      : `w-full rounded-lg px-3 py-2 ${selected ? 'bg-forest-50' : ''}`
    return (
      <li key={key} className={inBar ? 'flex' : undefined}>
        {reachable ? (
          <button type="button" onClick={() => open(tab)} aria-current={selected ? 'page' : undefined}
            className={`flex min-h-11 items-center gap-2 rounded-t-lg transition-colors hover:bg-forest-50 ${look}`}>{content}</button>
        ) : (
          <span className={`flex min-h-11 items-center gap-2 ${look}`}>{content}</span>
        )}
      </li>
    )
  }
  const items = (inBar: boolean): JSX.Element[] => [
    item('overview', <><LayoutGrid size={17} aria-hidden="true" className="mx-1.5 shrink-0 text-forest-700" /><span className="whitespace-nowrap text-[13px] font-semibold text-gray-900">Vue d&rsquo;ensemble</span></>, 'overview', true, inBar),
    ...steps.map((s, i) => item(s.key, <><StepDot step={s} index={i} /><StepText step={s} /></>, s.tab, s.reachable, inBar)),
  ]

  return (
    <nav aria-label="Étapes de la mission" className="@container">
      <ul className="hidden items-stretch justify-between gap-1 whitespace-nowrap @min-[1000px]:flex">{items(true)}</ul>
      <div className="mb-4 rounded-lg border border-gray-400 @min-[1000px]:hidden">
        <button type="button" onClick={() => setListOpen((v) => !v)} aria-expanded={listOpen}
          className="flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-2 hover:bg-forest-50">
          {current && <StepDot step={current} index={currentIndex} />}
          <span className="min-w-0 flex-1 text-left leading-tight">
            <span className="block text-sm font-semibold text-gray-900">Étape {currentIndex + 1} sur {steps.length} : {current?.label}</span>
            <span className="block text-xs text-gray-600">{isOverview ? current?.detail : `Écran ouvert : ${steps.find((s) => s.key === active)?.label ?? 'Risques'}`}</span>
          </span>
          <span className="text-[13px] font-semibold text-forest-700">{listOpen ? 'Fermer' : 'Étapes'}</span>
        </button>
        {listOpen && <ul className="border-t border-gray-200 p-2">{items(false)}</ul>}
      </div>
    </nav>
  )
}
