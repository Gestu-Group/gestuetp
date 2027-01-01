import { useEffect, useRef } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import { NaReasonNote } from '../../../missions/fieldwork/SubmissionNotes'
import { ConformityLevelBadge } from './ConformityLevelBadge'
import { FindingDetails } from './FindingDetails'
import { ObservationHistory } from './ObservationHistory'
import { ObservationPanel } from './ObservationPanel'
import { ResultQuestions } from './ResultQuestions'
import type { ClientMissionDetail } from '../useClientMissionDetail'
import { isUpdated, type ClientResult } from './clientResults'

interface Props {
  mission: ClientMissionDetail
  result: ClientResult
  /** Résultats de la liste en cours, pour passer de l'un à l'autre. */
  siblings: ClientResult[]
  canContribute: boolean
  canApprove: boolean
  onOpen: (id: string) => void
  onBack: () => void
  onSent: () => void
}

export function ResultExam({ mission, result, siblings, canContribute, canApprove, onOpen, onBack, onSent }: Props): JSX.Element {
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); window.scrollTo(0, 0) }, [result.id])
  const index = siblings.findIndex((r) => r.id === result.id)
  const last = result.observations.at(-1)
  const updated = isUpdated(result)
  const before = updated && last && last.previous_level !== result.level ? last.previous_level : null
  const nav = 'p-2 rounded-lg border border-gray-300 bg-white text-gray-700 hover:border-forest-700 disabled:opacity-40'

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-forest-700 hover:text-forest-900">
          <ArrowLeft size={15} aria-hidden="true" /> Tous les résultats
        </button>
        {index >= 0 && siblings.length > 1 && (
          <div className="flex items-center gap-2">
            <button type="button" className={nav} aria-label="Résultat précédent" disabled={index === 0} onClick={() => onOpen(siblings[index - 1].id)}><ChevronLeft size={16} /></button>
            <span className="text-[13px] text-gray-600">{index + 1} sur {siblings.length}</span>
            <button type="button" className={nav} aria-label="Résultat suivant" disabled={index === siblings.length - 1} onClick={() => onOpen(siblings[index + 1].id)}><ChevronRight size={16} /></button>
          </div>
        )}
      </div>

      <header>
        <p className="font-mono text-[13px] font-semibold text-forest-700">{result.code}</p>
        <h2 ref={titleRef} tabIndex={-1} className="text-[19px] font-bold text-gray-900 break-words outline-none">{result.name}</h2>
        <div className="flex items-center gap-x-4 gap-y-1 flex-wrap mt-1.5">
          {before && <span className="inline-flex items-center gap-2 text-[13px] text-gray-600">Avant <ConformityLevelBadge level={before} /></span>}
          <span className="inline-flex items-center gap-2 text-[13px] text-gray-600">{before && 'Maintenant'} <ConformityLevelBadge level={result.level} /></span>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
        <div className="space-y-4 min-w-0">
          {updated && <p className="rounded-xl bg-forest-50 border border-forest-300 p-4 text-[14px] text-forest-900"><strong>Le résultat a changé.</strong> L&apos;équipe d&apos;audit a retenu votre observation.</p>}
          <ObservationHistory observations={result.observations} />
          <section className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
            <h3 className="text-[14px] font-bold text-gray-900">Constat de l&apos;équipe d&apos;audit</h3>
            <NaReasonNote assessment={{ conformity_level: result.level, na_reason: result.naReason ?? null, na_details: result.naDetails ?? null }} />
            {result.findings.length === 0
              ? <p className="text-[14px] text-gray-600">Aucun constat détaillé pour ce contrôle.</p>
              : result.findings.map((f) => <FindingDetails key={f.id} finding={f} />)}
          </section>
          {updated && last && last.previous_findings.length > 0 && (
            <details className="bg-white border border-gray-200 rounded-xl p-5">
              <summary className="text-[14px] font-bold text-gray-900 cursor-pointer">Voir le constat précédent</summary>
              <div className="space-y-3 mt-3">{last.previous_findings.map((f) => <FindingDetails key={f.id} finding={f} />)}</div>
            </details>
          )}
          {result.requirement && (
            <details className="bg-white border border-gray-200 rounded-xl p-5">
              <summary className="text-[14px] font-bold text-gray-900 cursor-pointer">Ce que demande le référentiel</summary>
              <p className="text-[14px] text-gray-700 leading-relaxed whitespace-pre-wrap mt-2">{result.requirement}</p>
            </details>
          )}
        </div>

        {mission.asks_decision
          ? <aside className="lg:sticky lg:top-4"><ObservationPanel key={`${result.id}-${result.observations.length}`} mission={mission} result={result} canObserve={canContribute} canApprove={canApprove} onSent={onSent} /></aside>
          : <ResultQuestions key={result.id} assessmentId={result.id} canContribute={canContribute} />}
      </div>
    </div>
  )
}
